import { useState, useEffect, useCallback } from 'react';
import {
  collection,
  doc,
  getDoc,
  limit,
  onSnapshot,
  query,
  where,
  setDoc,
  updateDoc,
  deleteDoc,
  serverTimestamp,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  handleFirestoreError,
  OperationType,
} from './firebase';
import {
  Booking,
  BudgetEntry,
  BudgetEntryType,
  BudgetYearSetting,
  CLUB_ID,
  CourtId,
  DEFAULT_SLOTS,
  MaintenanceCategory,
  MaintenanceSlotId,
  MaintenanceStatus,
  MaintenanceTask,
  makeBookingDocId,
  makeBudgetSettingDocId,
  makeMonthlyAdjustmentDocId,
  makePaymentSlipDocId,
  MembershipType,
  MonthlyAdjustment,
  PaymentSlip,
  PaymentSlipFile,
  PaymentSlipMimeType,
  Player,
  sanitizeId,
  SlotId,
  SlotPricing,
  VALIDATION_CONSTRAINTS,
} from './types';

const SHARED_ACTOR_ID = 'club_shared_sync';

function getActorId(): string {
  return auth.currentUser?.uid || SHARED_ACTOR_ID;
}

function getTodayDateString(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

const INITIAL_SEED_PLAYERS: Player[] = [
  {
    id: 'player_ahmad_razak',
    clubId: CLUB_ID,
    name: 'Ahmad Razak',
    membershipCode: 'MBR-104',
    membershipType: 'Member',
    createdBy: SHARED_ACTOR_ID,
  },
  {
    id: 'player_mei_ling_tan',
    clubId: CLUB_ID,
    name: 'Mei Ling Tan',
    membershipCode: 'TM-209',
    membershipType: 'Team',
    createdBy: SHARED_ACTOR_ID,
  },
  {
    id: 'player_kavin_subra',
    clubId: CLUB_ID,
    name: 'Kavin Subramaniam',
    membershipCode: 'MBR-118',
    membershipType: 'Member',
    createdBy: SHARED_ACTOR_ID,
  },
  {
    id: 'player_sarah_farid',
    clubId: CLUB_ID,
    name: 'Sarah Farid',
    membershipCode: 'GST-302',
    membershipType: 'Guest',
    createdBy: SHARED_ACTOR_ID,
  },
];

export function useCourtStore() {
  const [cloudLoading, setCloudLoading] = useState(true);
  const [players, setPlayers] = useState<Player[]>(INITIAL_SEED_PLAYERS);
  const [bookings, setBookings] = useState<Booking[]>([]);
  const [slotPricing, setSlotPricing] = useState<SlotPricing[]>(() =>
    DEFAULT_SLOTS.map((s) => ({
      ...s,
      clubId: CLUB_ID,
      updatedBy: SHARED_ACTOR_ID,
    }))
  );
  const [monthlyAdjustments, setMonthlyAdjustments] = useState<MonthlyAdjustment[]>([]);
  const [maintenanceTasks, setMaintenanceTasks] = useState<MaintenanceTask[]>([]);
  const [paymentSlips, setPaymentSlips] = useState<PaymentSlip[]>([]);
  const [budgetSettings, setBudgetSettings] = useState<BudgetYearSetting[]>([]);
  const [budgetEntries, setBudgetEntries] = useState<BudgetEntry[]>([]);

  // Real-time Firestore listeners active automatically across all devices without login
  useEffect(() => {
    setCloudLoading(true);
    let initialSlotsChecked = false;
    let initialPlayersChecked = false;

    const playersQuery = query(collection(db, 'players'), where('clubId', '==', CLUB_ID), limit(500));
    const unsubPlayers = onSnapshot(
      playersQuery,
      async (snapshot) => {
        const list: Player[] = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<Player, 'id'>),
          id: d.id,
        }));
        list.sort((a, b) => a.name.localeCompare(b.name));

        if (list.length > 0) {
          setPlayers(list);
        }

        if (snapshot.metadata.fromCache) {
          return;
        }

        // Seed initial players into Firestore if cloud collection is completely empty
        if (!initialPlayersChecked && list.length === 0) {
          initialPlayersChecked = true;
          try {
            const actorId = getActorId();
            for (const p of INITIAL_SEED_PLAYERS) {
              const pRef = doc(db, 'players', p.id);
              const existingSnap = await getDoc(pRef);
              if (!existingSnap.exists()) {
                await setDoc(pRef, {
                  clubId: CLUB_ID,
                  name: p.name.slice(0, VALIDATION_CONSTRAINTS.PLAYER_NAME_MAX),
                  membershipCode: p.membershipCode.slice(
                    0,
                    VALIDATION_CONSTRAINTS.MEMBERSHIP_CODE_MAX
                  ),
                  membershipType: p.membershipType,
                  createdBy: actorId,
                  createdAt: serverTimestamp(),
                  updatedAt: serverTimestamp(),
                });
              }
            }
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, 'players');
          }
        } else {
          initialPlayersChecked = true;
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'players')
    );

    const slotsQuery = query(collection(db, 'slotPricing'), where('clubId', '==', CLUB_ID), limit(50));
    const unsubSlots = onSnapshot(
      slotsQuery,
      async (snapshot) => {
        const list: SlotPricing[] = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<SlotPricing, 'id'>),
          id: d.id as SlotId,
        }));

        if (list.length > 0) {
          const merged = DEFAULT_SLOTS.map((def) => {
            const found = list.find((item) => item.slotId === def.slotId);
            return (
              found || {
                ...def,
                clubId: CLUB_ID,
                updatedBy: getActorId(),
              }
            );
          });
          setSlotPricing(merged);
        }

        if (snapshot.metadata.fromCache) {
          return;
        }

        if (!initialSlotsChecked && list.length < DEFAULT_SLOTS.length) {
          initialSlotsChecked = true;
          try {
            const actorId = getActorId();
            const existingIds = new Set(list.map((x) => x.slotId));
            for (const s of DEFAULT_SLOTS) {
              if (!existingIds.has(s.slotId)) {
                const sRef = doc(db, 'slotPricing', s.slotId);
                const existingSnap = await getDoc(sRef);
                if (!existingSnap.exists()) {
                  await setDoc(sRef, {
                    clubId: CLUB_ID,
                    slotId: s.slotId,
                    label: s.label.slice(0, VALIDATION_CONSTRAINTS.SLOT_LABEL_MAX),
                    hours: s.hours,
                    fee: s.fee,
                    updatedBy: actorId,
                    createdAt: serverTimestamp(),
                    updatedAt: serverTimestamp(),
                  });
                }
              }
            }
          } catch (err) {
            handleFirestoreError(err, OperationType.WRITE, 'slotPricing');
          }
        } else {
          initialSlotsChecked = true;
        }
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'slotPricing')
    );

    const bookingsQuery = query(collection(db, 'bookings'), where('clubId', '==', CLUB_ID), limit(2000));
    const unsubBookings = onSnapshot(
      bookingsQuery,
      (snapshot) => {
        const list: Booking[] = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<Booking, 'id'>),
          id: d.id,
        }));
        list.sort((a, b) => {
          const cmpDate = a.date.localeCompare(b.date);
          if (cmpDate !== 0) return cmpDate;
          const cmpCourt = a.courtId.localeCompare(b.courtId);
          if (cmpCourt !== 0) return cmpCourt;
          return a.slotId.localeCompare(b.slotId);
        });
        setBookings(list);
        setCloudLoading(false);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'bookings')
    );

    const adjustmentsQuery = query(
      collection(db, 'monthlyAdjustments'),
      where('clubId', '==', CLUB_ID),
      limit(500)
    );
    const unsubAdjustments = onSnapshot(
      adjustmentsQuery,
      (snapshot) => {
        const list: MonthlyAdjustment[] = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<MonthlyAdjustment, 'id'>),
          id: d.id,
        }));
        setMonthlyAdjustments(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'monthlyAdjustments')
    );

    const maintenanceQuery = query(
      collection(db, 'maintenance'),
      where('clubId', '==', CLUB_ID),
      limit(500)
    );
    const unsubMaintenance = onSnapshot(
      maintenanceQuery,
      (snapshot) => {
        const list: MaintenanceTask[] = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<MaintenanceTask, 'id'>),
          id: d.id,
        }));
        list.sort((a, b) => b.date.localeCompare(a.date));
        setMaintenanceTasks(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'maintenance')
    );

    const paymentSlipsQuery = query(
      collection(db, 'paymentSlips'),
      where('clubId', '==', CLUB_ID),
      limit(500)
    );
    const unsubPaymentSlips = onSnapshot(
      paymentSlipsQuery,
      (snapshot) => {
        const list: PaymentSlip[] = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<PaymentSlip, 'id'>),
          id: d.id,
        }));
        setPaymentSlips(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'paymentSlips')
    );

    const budgetSettingsQuery = query(
      collection(db, 'budgetSettings'),
      where('clubId', '==', CLUB_ID),
      limit(100)
    );
    const unsubBudgetSettings = onSnapshot(
      budgetSettingsQuery,
      (snapshot) => {
        const list: BudgetYearSetting[] = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<BudgetYearSetting, 'id'>),
          id: d.id,
        }));
        setBudgetSettings(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'budgetSettings')
    );

    const budgetEntriesQuery = query(
      collection(db, 'budgetEntries'),
      where('clubId', '==', CLUB_ID),
      limit(1000)
    );
    const unsubBudgetEntries = onSnapshot(
      budgetEntriesQuery,
      (snapshot) => {
        const list: BudgetEntry[] = snapshot.docs.map((d) => ({
          ...(d.data() as Omit<BudgetEntry, 'id'>),
          id: d.id,
        }));
        list.sort((a, b) => b.date.localeCompare(a.date));
        setBudgetEntries(list);
      },
      (err) => handleFirestoreError(err, OperationType.LIST, 'budgetEntries')
    );

    return () => {
      unsubPlayers();
      unsubSlots();
      unsubBookings();
      unsubAdjustments();
      unsubMaintenance();
      unsubPaymentSlips();
      unsubBudgetSettings();
      unsubBudgetEntries();
    };
  }, []);

  // 1. Add Player (Direct Cloud Firestore Sync)
  const addPlayer = useCallback(
    async (
      name: string,
      membershipType: MembershipType,
      membershipCode?: string
    ): Promise<Player> => {
      const cleanName = name.trim().slice(0, VALIDATION_CONSTRAINTS.PLAYER_NAME_MAX);
      if (!cleanName) {
        throw new Error('Player name is required.');
      }
      const prefixMap: Record<MembershipType, string> = {
        Team: 'TM',
        Coach: 'CCH',
        Member: 'MBR',
        Guest: 'GST',
      };
      const prefix = prefixMap[membershipType] || membershipType.slice(0, 3).toUpperCase();
      const code = (
        membershipCode?.trim() ||
        `${prefix}-${Math.floor(100 + Math.random() * 900)}`
      ).slice(0, VALIDATION_CONSTRAINTS.MEMBERSHIP_CODE_MAX);

      const playerId = sanitizeId(
        `player_${cleanName.toLowerCase().replace(/\s+/g, '_')}_${Date.now().toString(36)}`
      );
      const actorId = getActorId();

      const newPlayer: Player = {
        id: playerId,
        clubId: CLUB_ID,
        name: cleanName,
        membershipCode: code,
        membershipType,
        createdBy: actorId,
      };

      try {
        await setDoc(doc(db, 'players', playerId), {
          clubId: CLUB_ID,
          name: cleanName,
          membershipCode: code,
          membershipType,
          createdBy: actorId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `players/${playerId}`);
      }

      return newPlayer;
    },
    []
  );

  // 1b. Update Player (Direct Cloud Firestore Sync + sync renamed playerName to existing bookings/adjustments)
  const updatePlayer = useCallback(
    async (
      playerId: string,
      name: string,
      membershipType: MembershipType
    ): Promise<void> => {
      const cleanName = name.trim().slice(0, VALIDATION_CONSTRAINTS.PLAYER_NAME_MAX);
      if (!cleanName) {
        throw new Error('Player name is required.');
      }
      const existingPlayer = players.find((p) => p.id === playerId);
      if (!existingPlayer) {
        throw new Error('Player record not found.');
      }

      const nameChanged = existingPlayer.name !== cleanName;
      const typeChanged = existingPlayer.membershipType !== membershipType;
      if (!nameChanged && !typeChanged) {
        return;
      }

      try {
        await updateDoc(doc(db, 'players', playerId), {
          name: cleanName,
          membershipType,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `players/${playerId}`);
      }

      if (nameChanged) {
        const BATCH_LIMIT = 400;
        const playerBookings = bookings.filter(
          (b) => b.playerId === playerId && b.playerName !== cleanName
        );
        for (let i = 0; i < playerBookings.length; i += BATCH_LIMIT) {
          const chunk = playerBookings.slice(i, i + BATCH_LIMIT);
          const batch = writeBatch(db);
          for (const b of chunk) {
            batch.update(doc(db, 'bookings', b.id), {
              playerName: cleanName,
              updatedAt: serverTimestamp(),
            });
          }
          try {
            await batch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, 'bookings');
          }
        }

        const playerAdjustments = monthlyAdjustments.filter(
          (a) => a.playerId === playerId && a.playerName !== cleanName
        );
        if (playerAdjustments.length > 0) {
          const actorId = getActorId();
          for (let i = 0; i < playerAdjustments.length; i += BATCH_LIMIT) {
            const chunk = playerAdjustments.slice(i, i + BATCH_LIMIT);
            const batch = writeBatch(db);
            for (const adj of chunk) {
              batch.update(doc(db, 'monthlyAdjustments', adj.id), {
                playerName: cleanName,
                updatedBy: actorId,
                updatedAt: serverTimestamp(),
              });
            }
            try {
              await batch.commit();
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, 'monthlyAdjustments');
            }
          }
        }

        const playerSlips = paymentSlips.filter(
          (s) => s.playerId === playerId && s.playerName !== cleanName
        );
        if (playerSlips.length > 0) {
          const actorId = getActorId();
          for (let i = 0; i < playerSlips.length; i += BATCH_LIMIT) {
            const chunk = playerSlips.slice(i, i + BATCH_LIMIT);
            const batch = writeBatch(db);
            for (const slip of chunk) {
              batch.update(doc(db, 'paymentSlips', slip.id), {
                playerName: cleanName,
                uploadedBy: actorId,
                updatedAt: serverTimestamp(),
              });
            }
            try {
              await batch.commit();
            } catch (err) {
              handleFirestoreError(err, OperationType.UPDATE, 'paymentSlips');
            }
          }
        }
      }
    },
    [bookings, monthlyAdjustments, paymentSlips, players]
  );

  // 2. Delete Player (Direct Cloud Firestore Sync)
  const deletePlayer = useCallback(async (playerId: string) => {
    try {
      await deleteDoc(doc(db, 'players', playerId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `players/${playerId}`);
    }
  }, []);

  // 3. Create Multi-Slot Bookings across Court A and/or Court B (Direct Cloud Firestore Sync)
  const createMultiSlotBookings = useCallback(
    async (params: {
      date: string;
      selections: Array<{ courtId: CourtId; slotId: SlotId }>;
      playerId: string;
      notes?: string;
    }) => {
      const { date, selections, playerId, notes = '' } = params;
      if (!VALIDATION_CONSTRAINTS.DATE_REGEX.test(date)) {
        throw new Error('Invalid date format. Expected YYYY-MM-DD.');
      }
      if (selections.length === 0) {
        throw new Error('Select at least one time slot to book.');
      }

      const player = players.find((p) => p.id === playerId);
      if (!player) {
        throw new Error('Please select a valid registered player.');
      }

      // Check for clashes against existing bookings and active maintenance blocks
      for (const { courtId, slotId } of selections) {
        const existingBooking = bookings.find(
          (b) => b.date === date && b.courtId === courtId && b.slotId === slotId
        );
        if (existingBooking) {
          throw new Error(
            `Clash detected: ${courtId} slot ${slotId} on ${date} is already booked by ${existingBooking.playerName}.`
          );
        }

        const maintClash = maintenanceTasks.find(
          (m) =>
            m.date === date &&
            m.courtId === courtId &&
            m.status !== 'completed' &&
            (m.slotId === 'ALL_DAY' || m.slotId === slotId)
        );
        if (maintClash) {
          throw new Error(
            `Maintenance lock: ${courtId} slot ${slotId} on ${date} is blocked for "${maintClash.title}".`
          );
        }
      }

      const month = date.slice(0, 7);
      const cleanNotes = notes.trim().slice(0, VALIDATION_CONSTRAINTS.BOOKING_NOTES_MAX);
      const actorId = getActorId();

      for (const { courtId, slotId } of selections) {
        const pricing = slotPricing.find((s) => s.slotId === slotId);
        const standardFee = pricing ? pricing.fee : 40;
        const bookingId = makeBookingDocId(date, courtId, slotId);

        try {
          await setDoc(doc(db, 'bookings', bookingId), {
            clubId: CLUB_ID,
            date,
            month,
            courtId,
            slotId,
            playerId: player.id,
            playerName: player.name.slice(0, VALIDATION_CONSTRAINTS.PLAYER_NAME_MAX),
            status: 'active',
            fee: standardFee,
            standardFee,
            notes: cleanNotes,
            createdBy: actorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, `bookings/${bookingId}`);
        }
      }
    },
    [bookings, maintenanceTasks, players, slotPricing]
  );

  // 3b. Create Recurring Quick Bookings across multiple dates, courts, and slots
  const createRecurringBookings = useCallback(
    async (params: {
      dates: string[];
      courts: CourtId[];
      slots: SlotId[];
      playerId: string;
      notes?: string;
    }): Promise<{ createdCount: number; skippedCount: number; totalFee: number }> => {
      const { dates, courts, slots, playerId, notes = '' } = params;
      if (dates.length === 0) {
        throw new Error('Select at least one repeating day in the month.');
      }
      if (courts.length === 0) {
        throw new Error('Select Court A, Court B, or Both.');
      }
      if (slots.length === 0) {
        throw new Error('Select at least one time slot.');
      }

      const player = players.find((p) => p.id === playerId);
      if (!player) {
        throw new Error('Please select a valid registered player.');
      }

      const cleanNotes = notes.trim().slice(0, VALIDATION_CONSTRAINTS.BOOKING_NOTES_MAX);
      const actorId = getActorId();

      const existingBookingKeys = new Set(
        bookings.map((b) => `${b.date}|${b.courtId}|${b.slotId}`)
      );
      const activeMaintList = maintenanceTasks.filter((m) => m.status !== 'completed');

      const toCreate: Array<{
        bookingId: string;
        date: string;
        month: string;
        courtId: CourtId;
        slotId: SlotId;
        standardFee: number;
      }> = [];
      let skippedCount = 0;

      for (const date of dates) {
        if (!VALIDATION_CONSTRAINTS.DATE_REGEX.test(date)) continue;
        const month = date.slice(0, 7);

        for (const courtId of courts) {
          for (const slotId of slots) {
            const key = `${date}|${courtId}|${slotId}`;
            const hasBookingClash = existingBookingKeys.has(key);
            const hasMaintClash = activeMaintList.some(
              (m) =>
                m.date === date &&
                m.courtId === courtId &&
                (m.slotId === 'ALL_DAY' || m.slotId === slotId)
            );

            if (hasBookingClash || hasMaintClash) {
              skippedCount += 1;
              continue;
            }

            const pricing = slotPricing.find((s) => s.slotId === slotId);
            const standardFee = pricing ? pricing.fee : 40;
            toCreate.push({
              bookingId: makeBookingDocId(date, courtId, slotId),
              date,
              month,
              courtId,
              slotId,
              standardFee,
            });
          }
        }
      }

      if (toCreate.length === 0) {
        throw new Error(
          'All matching slots for the selected days, courts, and time slots are already booked or locked for maintenance.'
        );
      }

      const BATCH_LIMIT = 400;
      for (let i = 0; i < toCreate.length; i += BATCH_LIMIT) {
        const chunk = toCreate.slice(i, i + BATCH_LIMIT);
        const batch = writeBatch(db);
        for (const item of chunk) {
          batch.set(doc(db, 'bookings', item.bookingId), {
            clubId: CLUB_ID,
            date: item.date,
            month: item.month,
            courtId: item.courtId,
            slotId: item.slotId,
            playerId: player.id,
            playerName: player.name.slice(0, VALIDATION_CONSTRAINTS.PLAYER_NAME_MAX),
            status: 'active',
            fee: item.standardFee,
            standardFee: item.standardFee,
            notes: cleanNotes,
            createdBy: actorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.CREATE, 'bookings');
        }
      }

      const totalFee = toCreate.reduce((sum, item) => sum + item.standardFee, 0);
      return {
        createdCount: toCreate.length,
        skippedCount,
        totalFee,
      };
    },
    [bookings, maintenanceTasks, players, slotPricing]
  );

  // 4. Toggle Rain Cancellation (Fee becomes MYR 0.00 when cancelled due to rain)
  const toggleRainCancellation = useCallback(
    async (bookingId: string, rainNote?: string) => {
      const target = bookings.find((b) => b.id === bookingId);
      if (!target) return;

      const isCurrentlyRainCancelled = target.status === 'rain_cancelled';
      const nextStatus = isCurrentlyRainCancelled ? 'active' : 'rain_cancelled';
      const nextFee = nextStatus === 'rain_cancelled' ? 0 : target.standardFee;
      const nextNotes =
        rainNote !== undefined
          ? rainNote.trim().slice(0, VALIDATION_CONSTRAINTS.BOOKING_NOTES_MAX)
          : nextStatus === 'rain_cancelled'
          ? 'Cancelled due to rain — fee waived to MYR 0.00'
          : target.notes;

      try {
        await updateDoc(doc(db, 'bookings', bookingId), {
          status: nextStatus,
          fee: nextFee,
          notes: nextNotes,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
      }
    },
    [bookings]
  );

  // 5. Admin Update Individual Booking Fee
  const updateBookingFee = useCallback(
    async (bookingId: string, newFee: number, notes?: string) => {
      const target = bookings.find((b) => b.id === bookingId);
      if (!target) return;
      const clampedFee = Math.max(
        0,
        Math.min(VALIDATION_CONSTRAINTS.MAX_SLOT_FEE, Number(newFee) || 0)
      );
      const effectiveFee = target.status === 'rain_cancelled' ? 0 : clampedFee;
      const nextNotes =
        notes !== undefined
          ? notes.trim().slice(0, VALIDATION_CONSTRAINTS.BOOKING_NOTES_MAX)
          : target.notes;

      try {
        await updateDoc(doc(db, 'bookings', bookingId), {
          playerId: target.playerId,
          playerName: target.playerName,
          fee: effectiveFee,
          standardFee: clampedFee,
          notes: nextNotes,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `bookings/${bookingId}`);
      }
    },
    [bookings]
  );

  // 6. Delete Booking (Frees slot completely)
  const deleteBooking = useCallback(async (bookingId: string) => {
    try {
      await deleteDoc(doc(db, 'bookings', bookingId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `bookings/${bookingId}`);
    }
  }, []);

  // 6b. Clear All Bookings for a Specific Month (YYYY-MM)
  const clearBookingsForMonth = useCallback(
    async (month: string): Promise<number> => {
      if (!VALIDATION_CONSTRAINTS.MONTH_REGEX.test(month)) {
        throw new Error('Invalid month format. Expected YYYY-MM.');
      }

      const targetBookings = bookings.filter((b) => b.month === month);
      if (targetBookings.length === 0) {
        return 0;
      }

      const BATCH_LIMIT = 400;
      for (let i = 0; i < targetBookings.length; i += BATCH_LIMIT) {
        const chunk = targetBookings.slice(i, i + BATCH_LIMIT);
        const batch = writeBatch(db);
        for (const item of chunk) {
          batch.delete(doc(db, 'bookings', item.id));
        }
        try {
          await batch.commit();
        } catch (err) {
          handleFirestoreError(err, OperationType.DELETE, 'bookings');
        }
      }

      const targetAdjustments = monthlyAdjustments.filter((a) => a.month === month);
      if (targetAdjustments.length > 0) {
        const actorId = getActorId();
        for (let i = 0; i < targetAdjustments.length; i += BATCH_LIMIT) {
          const chunk = targetAdjustments.slice(i, i + BATCH_LIMIT);
          const batch = writeBatch(db);
          for (const adj of chunk) {
            batch.update(doc(db, 'monthlyAdjustments', adj.id), {
              overrideTotal: -1,
              paymentStatus: 'unpaid',
              adminNote: '',
              playerName: adj.playerName,
              updatedBy: actorId,
              updatedAt: serverTimestamp(),
            });
          }
          try {
            await batch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.UPDATE, 'monthlyAdjustments');
          }
        }
      }

      const targetSlips = paymentSlips.filter((s) => s.month === month);
      if (targetSlips.length > 0) {
        for (let i = 0; i < targetSlips.length; i += 200) {
          const chunk = targetSlips.slice(i, i + 200);
          const fileSnaps = await Promise.all(
            chunk.map((s) => getDoc(doc(db, 'paymentSlipFiles', s.id)))
          );
          const batch = writeBatch(db);
          chunk.forEach((slip, idx) => {
            batch.delete(doc(db, 'paymentSlips', slip.id));
            if (fileSnaps[idx]?.exists()) {
              batch.delete(doc(db, 'paymentSlipFiles', slip.id));
            }
          });
          try {
            await batch.commit();
          } catch (err) {
            handleFirestoreError(err, OperationType.DELETE, 'paymentSlips');
          }
        }
      }

      return targetBookings.length;
    },
    [bookings, monthlyAdjustments, paymentSlips]
  );

  // 7. Admin Update Slot Default Rental Fee
  const updateSlotStandardFee = useCallback(
    async (slotId: SlotId, newFee: number) => {
      const clampedFee = Math.max(
        0,
        Math.min(VALIDATION_CONSTRAINTS.MAX_SLOT_FEE, Number(newFee) || 0)
      );
      const target = slotPricing.find((s) => s.slotId === slotId);
      if (!target) return;
      const actorId = getActorId();

      try {
        const slotRef = doc(db, 'slotPricing', slotId);
        const snap = await getDoc(slotRef);
        if (snap.exists()) {
          await updateDoc(slotRef, {
            fee: clampedFee,
            label: target.label.slice(0, VALIDATION_CONSTRAINTS.SLOT_LABEL_MAX),
            updatedBy: actorId,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(slotRef, {
            clubId: CLUB_ID,
            slotId,
            label: target.label.slice(0, VALIDATION_CONSTRAINTS.SLOT_LABEL_MAX),
            hours: target.hours,
            fee: clampedFee,
            updatedBy: actorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `slotPricing/${slotId}`);
      }
    },
    [slotPricing]
  );

  // 8. Admin Save Monthly Total Override / Payment Status for a Player
  const saveMonthlyAdjustment = useCallback(
    async (params: {
      month: string;
      playerId: string;
      playerName: string;
      overrideTotal: number;
      paymentStatus: 'unpaid' | 'paid';
      adminNote?: string;
    }) => {
      const {
        month,
        playerId,
        playerName,
        overrideTotal,
        paymentStatus,
        adminNote = '',
      } = params;
      const adjustmentId = makeMonthlyAdjustmentDocId(month, playerId);
      const safeOverride =
        overrideTotal < 0
          ? -1
          : Math.min(VALIDATION_CONSTRAINTS.MAX_MONTHLY_TOTAL, Number(overrideTotal) || 0);
      const cleanNote = adminNote.trim().slice(0, VALIDATION_CONSTRAINTS.ADMIN_NOTE_MAX);
      const cleanPlayerName = playerName
        .trim()
        .slice(0, VALIDATION_CONSTRAINTS.PLAYER_NAME_MAX);
      const actorId = getActorId();

      const existing = monthlyAdjustments.find((a) => a.id === adjustmentId);

      try {
        if (existing) {
          await updateDoc(doc(db, 'monthlyAdjustments', adjustmentId), {
            overrideTotal: safeOverride,
            paymentStatus,
            adminNote: cleanNote,
            playerName: cleanPlayerName,
            updatedBy: actorId,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(doc(db, 'monthlyAdjustments', adjustmentId), {
            clubId: CLUB_ID,
            month,
            playerId,
            playerName: cleanPlayerName,
            overrideTotal: safeOverride,
            paymentStatus,
            adminNote: cleanNote,
            updatedBy: actorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(
          err,
          existing ? OperationType.UPDATE : OperationType.CREATE,
          `monthlyAdjustments/${adjustmentId}`
        );
      }
    },
    [monthlyAdjustments]
  );

  // 9. Add Maintenance Task
  const addMaintenanceTask = useCallback(
    async (params: {
      date: string;
      courtId: CourtId;
      slotId: MaintenanceSlotId;
      title: string;
      category: MaintenanceCategory;
      technician: string;
      cost: number;
      status: MaintenanceStatus;
      notes: string;
    }) => {
      const cleanTitle = params.title.trim().slice(0, VALIDATION_CONSTRAINTS.MAINT_TITLE_MAX);
      if (!cleanTitle) {
        throw new Error('Maintenance title is required.');
      }
      const cleanTech = params.technician
        .trim()
        .slice(0, VALIDATION_CONSTRAINTS.MAINT_TECH_MAX);
      const cleanNotes = params.notes
        .trim()
        .slice(0, VALIDATION_CONSTRAINTS.MAINT_NOTES_MAX);
      const safeCost = Math.max(
        0,
        Math.min(VALIDATION_CONSTRAINTS.MAX_MONTHLY_TOTAL, Number(params.cost) || 0)
      );

      // Check if an active booking exists on that date/court/slot
      if (params.status !== 'completed') {
        const clashingBooking = bookings.find(
          (b) =>
            b.date === params.date &&
            b.courtId === params.courtId &&
            b.status === 'active' &&
            (params.slotId === 'ALL_DAY' || b.slotId === params.slotId)
        );
        if (clashingBooking) {
          throw new Error(
            `Cannot block ${params.courtId} (${params.slotId}) on ${params.date}: active booking exists for ${clashingBooking.playerName}. Cancel or remove the booking first.`
          );
        }
      }

      const maintId = sanitizeId(
        `maint_${params.date}_${params.courtId === 'Court A' ? 'CourtA' : 'CourtB'}_${params.slotId}_${Date.now().toString(36)}`
      );
      const actorId = getActorId();

      try {
        await setDoc(doc(db, 'maintenance', maintId), {
          clubId: CLUB_ID,
          date: params.date || getTodayDateString(),
          courtId: params.courtId,
          slotId: params.slotId,
          title: cleanTitle,
          category: params.category,
          technician: cleanTech || 'Club Maintenance Crew',
          cost: safeCost,
          status: params.status,
          notes: cleanNotes,
          createdBy: actorId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `maintenance/${maintId}`);
      }
    },
    [bookings]
  );

  // 10. Update Maintenance Status
  const updateMaintenanceStatus = useCallback(
    async (maintId: string, nextStatus: MaintenanceStatus) => {
      const target = maintenanceTasks.find((m) => m.id === maintId);
      if (!target) return;

      try {
        await updateDoc(doc(db, 'maintenance', maintId), {
          status: nextStatus,
          notes: target.notes,
          cost: target.cost,
          technician: target.technician,
          title: target.title,
          category: target.category,
          slotId: target.slotId,
          courtId: target.courtId,
          date: target.date,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `maintenance/${maintId}`);
      }
    },
    [maintenanceTasks]
  );

  // 11. Delete Maintenance Task
  const deleteMaintenanceTask = useCallback(async (maintId: string) => {
    try {
      await deleteDoc(doc(db, 'maintenance', maintId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `maintenance/${maintId}`);
    }
  }, []);

  // 12. Upload, Add Another, or Replace Payment Slip (Proof of Payment Image)
  const uploadPaymentSlip = useCallback(
    async (params: {
      month: string;
      playerId: string;
      playerName: string;
      fileName: string;
      mimeType: PaymentSlipMimeType;
      imageDataUrl: string;
      slipId?: string;
      createNew?: boolean;
    }): Promise<string> => {
      const {
        month,
        playerId,
        playerName,
        fileName,
        mimeType,
        imageDataUrl,
        slipId: explicitSlipId,
        createNew = false,
      } = params;
      if (!VALIDATION_CONSTRAINTS.MONTH_REGEX.test(month)) {
        throw new Error('Invalid billing month.');
      }
      if (!imageDataUrl || imageDataUrl.length > VALIDATION_CONSTRAINTS.SLIP_DATA_URL_MAX) {
        throw new Error('Payment slip image is too large. Please try another image.');
      }

      const slipId = explicitSlipId
        ? sanitizeId(explicitSlipId)
        : createNew
        ? makePaymentSlipDocId(
            month,
            playerId,
            `${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 6)}`
          )
        : makePaymentSlipDocId(month, playerId);

      const cleanPlayerName =
        playerName.trim().slice(0, VALIDATION_CONSTRAINTS.PLAYER_NAME_MAX) || 'Player';
      const cleanFileName =
        fileName.trim().slice(0, VALIDATION_CONSTRAINTS.SLIP_FILENAME_MAX) || 'payment-slip.jpg';
      const actorId = getActorId();

      const metaRef = doc(db, 'paymentSlips', slipId);
      const fileRef = doc(db, 'paymentSlipFiles', slipId);

      try {
        const [metaSnap, fileSnap] = await Promise.all([getDoc(metaRef), getDoc(fileRef)]);
        const batch = writeBatch(db);

        if (metaSnap.exists()) {
          batch.update(metaRef, {
            playerName: cleanPlayerName,
            fileName: cleanFileName,
            uploadedBy: actorId,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(metaRef, {
            clubId: CLUB_ID,
            month,
            playerId,
            playerName: cleanPlayerName,
            fileName: cleanFileName,
            uploadedBy: actorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        if (fileSnap.exists()) {
          batch.update(fileRef, {
            fileName: cleanFileName,
            mimeType,
            imageDataUrl,
            uploadedBy: actorId,
            updatedAt: serverTimestamp(),
          });
        } else {
          batch.set(fileRef, {
            clubId: CLUB_ID,
            month,
            playerId,
            fileName: cleanFileName,
            mimeType,
            imageDataUrl,
            uploadedBy: actorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }

        await batch.commit();
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `paymentSlips/${slipId}`);
      }

      return slipId;
    },
    []
  );

  // 13. Fetch Full Payment Slip Image On-Demand by Slip ID
  const getPaymentSlipFile = useCallback(
    async (slipId: string): Promise<PaymentSlipFile | null> => {
      const cleanId = sanitizeId(slipId);
      try {
        const snap = await getDoc(doc(db, 'paymentSlipFiles', cleanId));
        if (!snap.exists()) return null;
        return {
          ...(snap.data() as Omit<PaymentSlipFile, 'id'>),
          id: snap.id,
        };
      } catch (err) {
        handleFirestoreError(err, OperationType.GET, `paymentSlipFiles/${cleanId}`);
        return null;
      }
    },
    []
  );

  // 14. Delete Payment Slip (Metadata + Image Payload) by Slip ID
  const deletePaymentSlip = useCallback(async (slipId: string): Promise<void> => {
    const cleanId = sanitizeId(slipId);
    const metaRef = doc(db, 'paymentSlips', cleanId);
    const fileRef = doc(db, 'paymentSlipFiles', cleanId);
    try {
      const [metaSnap, fileSnap] = await Promise.all([getDoc(metaRef), getDoc(fileRef)]);
      const batch = writeBatch(db);
      if (metaSnap.exists()) {
        batch.delete(metaRef);
      }
      if (fileSnap.exists()) {
        batch.delete(fileRef);
      }
      if (metaSnap.exists() || fileSnap.exists()) {
        await batch.commit();
      }
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `paymentSlips/${cleanId}`);
    }
  }, []);

  // 15. Save Annual Last Year Balance Setting
  const saveBudgetYearSetting = useCallback(
    async (params: { year: string; lastYearBalance: number; notes?: string }): Promise<void> => {
      const { year, lastYearBalance, notes = '' } = params;
      if (!VALIDATION_CONSTRAINTS.YEAR_REGEX.test(year)) {
        throw new Error('Invalid budget year.');
      }
      const safeBalance = Math.max(
        -VALIDATION_CONSTRAINTS.MAX_BUDGET_AMOUNT,
        Math.min(VALIDATION_CONSTRAINTS.MAX_BUDGET_AMOUNT, Number(lastYearBalance) || 0)
      );
      const cleanNotes = notes.trim().slice(0, VALIDATION_CONSTRAINTS.BUDGET_SETTING_NOTES_MAX);
      const settingId = makeBudgetSettingDocId(year);
      const actorId = getActorId();
      const settingRef = doc(db, 'budgetSettings', settingId);

      try {
        const snap = await getDoc(settingRef);
        if (snap.exists()) {
          await updateDoc(settingRef, {
            lastYearBalance: safeBalance,
            notes: cleanNotes,
            updatedBy: actorId,
            updatedAt: serverTimestamp(),
          });
        } else {
          await setDoc(settingRef, {
            clubId: CLUB_ID,
            year,
            lastYearBalance: safeBalance,
            notes: cleanNotes,
            updatedBy: actorId,
            createdAt: serverTimestamp(),
            updatedAt: serverTimestamp(),
          });
        }
      } catch (err) {
        handleFirestoreError(err, OperationType.WRITE, `budgetSettings/${settingId}`);
      }
    },
    []
  );

  // 16. Add Budget Income / Expense Entry
  const addBudgetEntry = useCallback(
    async (params: {
      date: string;
      entryType: BudgetEntryType;
      category: string;
      title: string;
      amount: number;
      notes?: string;
    }): Promise<void> => {
      const cleanDate = VALIDATION_CONSTRAINTS.DATE_REGEX.test(params.date)
        ? params.date
        : getTodayDateString();
      const year = cleanDate.slice(0, 4);
      const cleanCategory = params.category
        .trim()
        .slice(0, VALIDATION_CONSTRAINTS.BUDGET_CATEGORY_MAX);
      if (!cleanCategory) {
        throw new Error('Category / income type is required.');
      }
      const cleanTitle = params.title.trim().slice(0, VALIDATION_CONSTRAINTS.BUDGET_TITLE_MAX);
      if (!cleanTitle) {
        throw new Error('Description is required.');
      }
      const safeAmount = Math.max(
        0,
        Math.min(VALIDATION_CONSTRAINTS.MAX_BUDGET_AMOUNT, Number(params.amount) || 0)
      );
      if (safeAmount <= 0) {
        throw new Error('Amount must be greater than MYR 0.00.');
      }
      const cleanNotes = (params.notes || '')
        .trim()
        .slice(0, VALIDATION_CONSTRAINTS.BUDGET_NOTES_MAX);
      const entryId = sanitizeId(
        `budget_${params.entryType}_${cleanDate}_${Date.now().toString(36)}_${Math.random()
          .toString(36)
          .slice(2, 6)}`
      );
      const actorId = getActorId();

      try {
        await setDoc(doc(db, 'budgetEntries', entryId), {
          clubId: CLUB_ID,
          year,
          date: cleanDate,
          entryType: params.entryType,
          category: cleanCategory,
          title: cleanTitle,
          amount: safeAmount,
          notes: cleanNotes,
          createdBy: actorId,
          createdAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.CREATE, `budgetEntries/${entryId}`);
      }
    },
    []
  );

  // 17. Update Budget Income / Expense Entry
  const updateBudgetEntry = useCallback(
    async (
      entryId: string,
      params: {
        date: string;
        entryType: BudgetEntryType;
        category: string;
        title: string;
        amount: number;
        notes?: string;
      }
    ): Promise<void> => {
      const cleanId = sanitizeId(entryId);
      const cleanDate = VALIDATION_CONSTRAINTS.DATE_REGEX.test(params.date)
        ? params.date
        : getTodayDateString();
      const year = cleanDate.slice(0, 4);
      const cleanCategory = params.category
        .trim()
        .slice(0, VALIDATION_CONSTRAINTS.BUDGET_CATEGORY_MAX);
      if (!cleanCategory) {
        throw new Error('Category / income type is required.');
      }
      const cleanTitle = params.title.trim().slice(0, VALIDATION_CONSTRAINTS.BUDGET_TITLE_MAX);
      if (!cleanTitle) {
        throw new Error('Description is required.');
      }
      const safeAmount = Math.max(
        0,
        Math.min(VALIDATION_CONSTRAINTS.MAX_BUDGET_AMOUNT, Number(params.amount) || 0)
      );
      if (safeAmount <= 0) {
        throw new Error('Amount must be greater than MYR 0.00.');
      }
      const cleanNotes = (params.notes || '')
        .trim()
        .slice(0, VALIDATION_CONSTRAINTS.BUDGET_NOTES_MAX);

      try {
        await updateDoc(doc(db, 'budgetEntries', cleanId), {
          year,
          date: cleanDate,
          entryType: params.entryType,
          category: cleanCategory,
          title: cleanTitle,
          amount: safeAmount,
          notes: cleanNotes,
          updatedAt: serverTimestamp(),
        });
      } catch (err) {
        handleFirestoreError(err, OperationType.UPDATE, `budgetEntries/${cleanId}`);
      }
    },
    []
  );

  // 18. Delete Budget Income / Expense Entry
  const deleteBudgetEntry = useCallback(async (entryId: string): Promise<void> => {
    const cleanId = sanitizeId(entryId);
    try {
      await deleteDoc(doc(db, 'budgetEntries', cleanId));
    } catch (err) {
      handleFirestoreError(err, OperationType.DELETE, `budgetEntries/${cleanId}`);
    }
  }, []);

  return {
    cloudLoading,
    players,
    bookings,
    slotPricing,
    monthlyAdjustments,
    maintenanceTasks,
    paymentSlips,
    budgetSettings,
    budgetEntries,
    addPlayer,
    updatePlayer,
    deletePlayer,
    createMultiSlotBookings,
    createRecurringBookings,
    toggleRainCancellation,
    updateBookingFee,
    deleteBooking,
    clearBookingsForMonth,
    updateSlotStandardFee,
    saveMonthlyAdjustment,
    addMaintenanceTask,
    updateMaintenanceStatus,
    deleteMaintenanceTask,
    uploadPaymentSlip,
    getPaymentSlipFile,
    deletePaymentSlip,
    saveBudgetYearSetting,
    addBudgetEntry,
    updateBudgetEntry,
    deleteBudgetEntry,
  };
}
