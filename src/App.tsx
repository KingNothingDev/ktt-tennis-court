/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React, { useState, useMemo, useEffect, Component, ErrorInfo, ReactNode } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  Calendar,
  CloudRain,
  Check,
  Plus,
  Trash2,
  Wrench,
  Sliders,
  UserPlus,
  AlertCircle,
  ChevronLeft,
  ChevronRight,
  RotateCcw,
  Cloud,
  Edit3,
  Lock,
  X,
  FileText,
  Printer,
  Download,
  Repeat,
  Moon,
  Sun,
  Upload,
  Image as ImageIcon,
  Wallet,
} from 'lucide-react';
import { useCourtStore } from './useCourtStore';
import { BudgetReportTab } from './BudgetReportTab';
import {
  COURTS,
  CourtId,
  DEFAULT_SLOTS,
  formatMYR,
  MaintenanceCategory,
  MaintenanceSlotId,
  MaintenanceStatus,
  MembershipType,
  PaymentSlip,
  PaymentSlipFile,
  PaymentSlipMimeType,
  SlotId,
  VALIDATION_CONSTRAINTS,
} from './types';

// Error Boundary to surface structured Firestore permission errors cleanly
interface ErrorBoundaryProps {
  children: ReactNode;
}
interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

class FirestoreErrorBoundary extends Component<ErrorBoundaryProps, ErrorBoundaryState> {
  constructor(props: ErrorBoundaryProps) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: Error): ErrorBoundaryState {
    return {
      hasError: true,
      errorMessage: error.message || 'An unexpected cloud synchronization error occurred.',
    };
  }

  componentDidCatch(error: Error, errorInfo: ErrorInfo) {
    console.error('Uncaught application error:', error, errorInfo);
  }

  render() {
    if (this.state.hasError) {
      let parsedDetails: Record<string, unknown> | null = null;
      try {
        parsedDetails = JSON.parse(this.state.errorMessage);
      } catch {
        parsedDetails = null;
      }

      return (
        <div className="min-h-screen flex items-center justify-center p-6">
          <div className="max-w-xl w-full ios-glass-panel rounded-[28px] p-6 sm:p-7">
            <div className="flex items-start gap-3.5">
              <div className="w-10 h-10 rounded-full bg-rose-500/12 text-rose-600 flex items-center justify-center shrink-0">
                <AlertCircle className="w-5 h-5" />
              </div>
              <div className="space-y-3 flex-1 min-w-0">
                <h2 className="text-lg font-bold tracking-tight text-slate-900 font-display">
                  Cloud Storage Permission or Sync Error
                </h2>
                <p className="text-sm text-slate-600 leading-relaxed">
                  The requested operation was rejected by cloud security rules or network constraints.
                </p>
                {parsedDetails ? (
                  <pre className="p-3.5 bg-slate-900/[0.04] border border-slate-900/[0.06] rounded-2xl text-xs font-mono text-slate-700 overflow-x-auto">
                    {JSON.stringify(parsedDetails, null, 2)}
                  </pre>
                ) : (
                  <p className="p-3.5 bg-slate-900/[0.04] border border-slate-900/[0.06] rounded-2xl text-xs font-mono text-slate-700">
                    {this.state.errorMessage}
                  </p>
                )}
                <button
                  onClick={() => this.setState({ hasError: false, errorMessage: '' })}
                  className="px-5 py-2.5 text-sm font-semibold text-white bg-emerald-700 rounded-full hover:bg-emerald-600 ios-pressable shadow-[0_4px_14px_rgba(4,120,87,0.28)]"
                >
                  Retry & Return to Workspace
                </button>
              </div>
            </div>
          </div>
        </div>
      );
    }
    return this.props.children;
  }
}

type ActiveTab = 'booking' | 'monthly' | 'maintenance' | 'admin' | 'budget';

function getTodayStr(): string {
  const now = new Date();
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function getCurrentMonthStr(): string {
  return getTodayStr().slice(0, 7);
}

function getDefaultAdminPasswordDDMMYYYY(): string {
  const now = new Date();
  const dd = String(now.getDate()).padStart(2, '0');
  const mm = String(now.getMonth() + 1).padStart(2, '0');
  const yyyy = String(now.getFullYear());
  return `${dd}${mm}${yyyy}`;
}

function addDays(dateStr: string, delta: number): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  const dt = new Date(y, m - 1, d + delta);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  const nd = String(dt.getDate()).padStart(2, '0');
  return `${ny}-${nm}-${nd}`;
}

function addMonths(monthStr: string, delta: number): string {
  const [y, m] = monthStr.split('-').map(Number);
  const dt = new Date(y, m - 1 + delta, 1);
  const ny = dt.getFullYear();
  const nm = String(dt.getMonth() + 1).padStart(2, '0');
  return `${ny}-${nm}`;
}

function formatReadableDate(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return dateStr;
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-MY', {
    weekday: 'short',
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function formatDDMMYYYY(dateStr: string): string {
  const [y, m, d] = dateStr.split('-');
  if (!y || !m || !d) return dateStr;
  return `${d.padStart(2, '0')}-${m.padStart(2, '0')}-${y}`;
}

function formatReadableMonth(monthStr: string): string {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m) return monthStr;
  const dt = new Date(y, m - 1, 1);
  return dt.toLocaleDateString('en-MY', {
    month: 'long',
    year: 'numeric',
  });
}

function getDayOfWeekName(dateStr: string): string {
  const [y, m, d] = dateStr.split('-').map(Number);
  if (!y || !m || !d) return '';
  const dt = new Date(y, m - 1, d);
  return dt.toLocaleDateString('en-US', { weekday: 'long' });
}

const WEEKDAY_OPTIONS = [
  { day: 1, short: 'Mon', label: 'Monday' },
  { day: 2, short: 'Tue', label: 'Tuesday' },
  { day: 3, short: 'Wed', label: 'Wednesday' },
  { day: 4, short: 'Thu', label: 'Thursday' },
  { day: 5, short: 'Fri', label: 'Friday' },
  { day: 6, short: 'Sat', label: 'Saturday' },
  { day: 0, short: 'Sun', label: 'Sunday' },
] as const;

function getMatchingDatesInMonth(monthStr: string, weekdays: number[]): string[] {
  const [y, m] = monthStr.split('-').map(Number);
  if (!y || !m || weekdays.length === 0) return [];
  const daySet = new Set(weekdays);
  const daysInMonth = new Date(y, m, 0).getDate();
  const matches: string[] = [];
  const mm = String(m).padStart(2, '0');
  for (let d = 1; d <= daysInMonth; d += 1) {
    const dt = new Date(y, m - 1, d);
    if (daySet.has(dt.getDay())) {
      matches.push(`${y}-${mm}-${String(d).padStart(2, '0')}`);
    }
  }
  return matches;
}

async function compressPaymentSlipImage(file: File): Promise<{
  fileName: string;
  mimeType: PaymentSlipMimeType;
  imageDataUrl: string;
}> {
  if (!file.type.startsWith('image/')) {
    throw new Error('Please choose an image file (JPG, PNG, or WEBP).');
  }
  if (file.size > 15 * 1024 * 1024) {
    throw new Error('Image file is too large (max 15 MB).');
  }

  const rawDataUrl = await new Promise<string>((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string') {
        resolve(reader.result);
      } else {
        reject(new Error('Unable to read the selected image.'));
      }
    };
    reader.onerror = () => reject(new Error('Unable to read the selected image.'));
    reader.readAsDataURL(file);
  });

  const img = await new Promise<HTMLImageElement>((resolve, reject) => {
    const image = new Image();
    image.onload = () => resolve(image);
    image.onerror = () => reject(new Error('Unsupported image format. Please use JPG, PNG, or WEBP.'));
    image.src = rawDataUrl;
  });

  const maxTargetChars = VALIDATION_CONSTRAINTS.SLIP_DATA_URL_MAX - 15000;
  const attempts: Array<{ maxDim: number; quality: number }> = [
    { maxDim: 1200, quality: 0.78 },
    { maxDim: 960, quality: 0.68 },
    { maxDim: 760, quality: 0.56 },
    { maxDim: 600, quality: 0.45 },
  ];

  const baseName = file.name.replace(/\.[^.]+$/, '') || 'payment-slip';
  const cleanFileName = `${baseName.slice(0, VALIDATION_CONSTRAINTS.SLIP_FILENAME_MAX - 4)}.jpg`;

  for (const attempt of attempts) {
    const scale = Math.min(1, attempt.maxDim / Math.max(img.width, img.height, 1));
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));
    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) {
      throw new Error('Image processing is not available in this browser.');
    }
    ctx.fillStyle = '#FFFFFF';
    ctx.fillRect(0, 0, width, height);
    ctx.drawImage(img, 0, 0, width, height);

    const compressed = canvas.toDataURL('image/jpeg', attempt.quality);
    if (compressed.length <= maxTargetChars) {
      return {
        fileName: cleanFileName,
        mimeType: 'image/jpeg',
        imageDataUrl: compressed,
      };
    }
  }

  throw new Error('Image could not be compressed enough. Please upload a smaller screenshot or photo.');
}

function CourtBookingWorkspace() {
  const {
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
  } = useCourtStore();

  const [activeTab, setActiveTab] = useState<ActiveTab>('booking');

  // Dark Mode Toggle State (persisted in localStorage)
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('ktt_dark_mode') === 'true';
    } catch {
      return false;
    }
  });

  useEffect(() => {
    document.documentElement.classList.toggle('dark', darkMode);
    try {
      window.localStorage.setItem('ktt_dark_mode', String(darkMode));
    } catch {
      // Ignore storage quota / privacy mode restrictions
    }
  }, [darkMode]);

  // Protected Tabs Lock State (Maintenance, Admin & Rates, and Budget Report require password)
  const [unlockedProtectedTabs, setUnlockedProtectedTabs] = useState<{
    maintenance: boolean;
    admin: boolean;
    budget: boolean;
  }>({ maintenance: false, admin: false, budget: false });
  const [pendingUnlockTab, setPendingUnlockTab] = useState<
    'maintenance' | 'admin' | 'budget' | null
  >(null);
  const [tabPasswordInput, setTabPasswordInput] = useState<string>('');
  const [tabPasswordError, setTabPasswordError] = useState<string | null>(null);

  // Booking Tab State
  const [selectedDate, setSelectedDate] = useState<string>(() => getTodayStr());
  const [selectedSlots, setSelectedSlots] = useState<
    Array<{ courtId: CourtId; slotId: SlotId }>
  >([]);
  const [selectedPlayerId, setSelectedPlayerId] = useState<string>(() => players[0]?.id || '');
  const [bookingNotes, setBookingNotes] = useState<string>('');
  const [bookingFeedback, setBookingFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Add New User Inline Form State
  const [showAddUserForm, setShowAddUserForm] = useState(false);
  const [newUserName, setNewUserName] = useState('');
  const [newUserType, setNewUserType] = useState<MembershipType>('Member');
  const [newUserCode, setNewUserCode] = useState('');

  // Monthly Ledger Tab State
  const [selectedMonth, setSelectedMonth] = useState<string>(() => getTodayStr().slice(0, 7));
  const [monthlyCourtFilter, setMonthlyCourtFilter] = useState<'ALL' | CourtId>('ALL');
  const [monthlyStatusFilter, setMonthlyStatusFilter] = useState<'ALL' | 'active' | 'rain_cancelled'>('ALL');
  const [monthlyPlayerFilter, setMonthlyPlayerFilter] = useState<string>('ALL');
  const [editingMonthlyPlayerId, setEditingMonthlyPlayerId] = useState<string | null>(null);
  const [monthlyNoteInput, setMonthlyNoteInput] = useState<string>('');
  const [monthlyPaymentInput, setMonthlyPaymentInput] = useState<'unpaid' | 'paid'>('unpaid');

  // Clear Current Month Bookings Toggle State
  const [isClearMonthUnlocked, setIsClearMonthUnlocked] = useState<boolean>(false);
  const [showClearMonthPasswordModal, setShowClearMonthPasswordModal] = useState<boolean>(false);
  const [clearMonthPasswordInput, setClearMonthPasswordInput] = useState<string>('');
  const [clearMonthPasswordError, setClearMonthPasswordError] = useState<string | null>(null);
  const [showClearMonthToggle, setShowClearMonthToggle] = useState<boolean>(false);
  const [isClearingMonth, setIsClearingMonth] = useState<boolean>(false);
  const [clearMonthFeedback, setClearMonthFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Admin Password Prompt State for Edit Monthly Total
  const [pendingPasswordPlayerId, setPendingPasswordPlayerId] = useState<string | null>(null);
  const [adminPasswordInput, setAdminPasswordInput] = useState<string>('');
  const [adminPasswordError, setAdminPasswordError] = useState<string | null>(null);

  // Password Prompt State for Deleting a Booked Slot
  const [pendingDeleteBooking, setPendingDeleteBooking] = useState<{
    id: string;
    courtId: CourtId;
    slotId: SlotId;
    playerName: string;
  } | null>(null);
  const [deleteBookingPasswordInput, setDeleteBookingPasswordInput] = useState<string>('');
  const [deleteBookingPasswordError, setDeleteBookingPasswordError] = useState<string | null>(null);
  const [isDeletingBooking, setIsDeletingBooking] = useState<boolean>(false);

  // Official Receipt Popup Modal State
  const [receiptPlayerId, setReceiptPlayerId] = useState<string | null>(null);
  const [isDownloadingReceipt, setIsDownloadingReceipt] = useState<boolean>(false);

  // Quick Booking (Monthly Repeating) Popup Modal State
  const [showQuickBookingModal, setShowQuickBookingModal] = useState(false);
  const [quickBookingMonth, setQuickBookingMonth] = useState<string>(() =>
    getCurrentMonthStr()
  );
  const [quickBookingPlayerId, setQuickBookingPlayerId] = useState<string>('');
  const [quickBookingDays, setQuickBookingDays] = useState<number[]>([]);
  const [quickBookingCourtMode, setQuickBookingCourtMode] = useState<
    'Court A' | 'Court B' | 'BOTH'
  >('Court A');
  const [quickBookingSlots, setQuickBookingSlots] = useState<SlotId[]>([]);
  const [quickBookingNotes, setQuickBookingNotes] = useState<string>('');
  const [quickBookingError, setQuickBookingError] = useState<string | null>(null);
  const [isSubmittingQuickBooking, setIsSubmittingQuickBooking] = useState<boolean>(false);

  // Individual Booking Fee Edit State
  const [editingBookingId, setEditingBookingId] = useState<string | null>(null);
  const [editingBookingFeeInput, setEditingBookingFeeInput] = useState<string>('');

  // Maintenance Tab State
  const [maintDate, setMaintDate] = useState<string>(() => getTodayStr());
  const [maintCourt, setMaintCourt] = useState<CourtId>('Court A');
  const [maintSlot, setMaintSlot] = useState<MaintenanceSlotId>('0800-1000');
  const [maintTitle, setMaintTitle] = useState<string>('');
  const [maintCategory, setMaintCategory] = useState<MaintenanceCategory>('Surface Resurfacing');
  const [maintTechnician, setMaintTechnician] = useState<string>('');
  const [maintCost, setMaintCost] = useState<string>('0');
  const [maintStatus, setMaintStatus] = useState<MaintenanceStatus>('scheduled');
  const [maintNotes, setMaintNotes] = useState<string>('');
  const [maintFeedback, setMaintFeedback] = useState<{
    type: 'success' | 'error';
    message: string;
  } | null>(null);

  // Admin Slot Rate Drafts & Player Edit State
  const [slotFeeDrafts, setSlotFeeDrafts] = useState<Record<string, string>>({});
  const [adminFeedback, setAdminFeedback] = useState<string | null>(null);
  const [editingPlayerId, setEditingPlayerId] = useState<string | null>(null);
  const [editPlayerName, setEditPlayerName] = useState<string>('');
  const [editPlayerType, setEditPlayerType] = useState<MembershipType>('Member');
  const [isSavingPlayerEdit, setIsSavingPlayerEdit] = useState<boolean>(false);

  // Keep selectedPlayerId valid when players list updates
  const effectivePlayerId = useMemo(() => {
    if (players.some((p) => p.id === selectedPlayerId)) {
      return selectedPlayerId;
    }
    return players[0]?.id || '';
  }, [players, selectedPlayerId]);

  // 7-day strip around selectedDate
  const weekDays = useMemo(() => {
    return [-2, -1, 0, 1, 2, 3, 4].map((offset) => addDays(selectedDate, offset));
  }, [selectedDate]);

  // Map slot pricing for quick lookup
  const slotPriceMap = useMemo(() => {
    const map = new Map<SlotId, number>();
    DEFAULT_SLOTS.forEach((s) => map.set(s.slotId, s.fee));
    slotPricing.forEach((s) => map.set(s.slotId, s.fee));
    return map;
  }, [slotPricing]);

  // Bookings for selectedDate
  const bookingsForSelectedDate = useMemo(() => {
    return bookings.filter((b) => b.date === selectedDate);
  }, [bookings, selectedDate]);

  // Active maintenance tasks for selectedDate
  const maintenanceForSelectedDate = useMemo(() => {
    return maintenanceTasks.filter(
      (m) => m.date === selectedDate && m.status !== 'completed'
    );
  }, [maintenanceTasks, selectedDate]);

  // Toggle slot selection across both Court A and Court B
  const handleToggleSlot = (courtId: CourtId, slotId: SlotId) => {
    setBookingFeedback(null);
    setSelectedSlots((prev) => {
      const exists = prev.some(
        (item) => item.courtId === courtId && item.slotId === slotId
      );
      const next = exists
        ? prev.filter((item) => !(item.courtId === courtId && item.slotId === slotId))
        : [...prev, { courtId, slotId }];

      const slotOrder = new Map<SlotId, number>(
        DEFAULT_SLOTS.map((s, idx) => [s.slotId, idx])
      );
      return next.sort((a, b) => {
        const courtCmp = a.courtId.localeCompare(b.courtId);
        if (courtCmp !== 0) return courtCmp;
        return (slotOrder.get(a.slotId) ?? 99) - (slotOrder.get(b.slotId) ?? 99);
      });
    });
  };

  // Total fee for currently selected slots across Court A and Court B
  const selectedSlotsTotalFee = useMemo(() => {
    return selectedSlots.reduce(
      (sum, item) => sum + (slotPriceMap.get(item.slotId) ?? 40),
      0
    );
  }, [selectedSlots, slotPriceMap]);

  // Handle adding a new player inline
  const handleCreatePlayer = async (e: React.FormEvent) => {
    e.preventDefault();
    setBookingFeedback(null);
    try {
      const created = await addPlayer(newUserName, newUserType, newUserCode);
      setSelectedPlayerId(created.id);
      setNewUserName('');
      setNewUserCode('');
      setShowAddUserForm(false);
      setBookingFeedback({
        type: 'success',
        message: `Added player "${created.name}" (${created.membershipCode}) and selected for booking.`,
      });
    } catch (err) {
      setBookingFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not add player.',
      });
    }
  };

  // Confirm multi-slot booking across Court A and/or Court B
  const handleConfirmBooking = async () => {
    setBookingFeedback(null);
    if (!effectivePlayerId) {
      setBookingFeedback({
        type: 'error',
        message: 'Please select a player or add a new user first.',
      });
      return;
    }
    if (selectedSlots.length === 0) {
      setBookingFeedback({
        type: 'error',
        message: 'Select one or more available time slots on Court A or Court B.',
      });
      return;
    }
    try {
      const count = selectedSlots.length;
      const courtsBooked = Array.from(new Set(selectedSlots.map((s) => s.courtId))).join(' & ');
      await createMultiSlotBookings({
        date: selectedDate,
        selections: selectedSlots,
        playerId: effectivePlayerId,
        notes: bookingNotes,
      });
      setSelectedSlots([]);
      setBookingNotes('');
      setBookingFeedback({
        type: 'success',
        message: `Confirmed ${count} slot${count > 1 ? 's' : ''} (${courtsBooked}) for ${formatReadableDate(selectedDate)}.`,
      });
    } catch (err) {
      setBookingFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to create booking.',
      });
    }
  };

  // Quick Booking (Repeating Days of Selected Month) Helpers & Preview
  const openQuickBookingModal = () => {
    setQuickBookingMonth(getCurrentMonthStr());
    setQuickBookingPlayerId(effectivePlayerId);
    setQuickBookingDays([]);
    setQuickBookingCourtMode('Court A');
    setQuickBookingSlots([]);
    setQuickBookingNotes('');
    setQuickBookingError(null);
    setShowQuickBookingModal(true);
  };

  const toggleQuickBookingDay = (dayNum: number) => {
    setQuickBookingError(null);
    setQuickBookingDays((prev) =>
      prev.includes(dayNum) ? prev.filter((d) => d !== dayNum) : [...prev, dayNum]
    );
  };

  const toggleQuickBookingSlot = (slotId: SlotId) => {
    setQuickBookingError(null);
    setQuickBookingSlots((prev) =>
      prev.includes(slotId) ? prev.filter((s) => s !== slotId) : [...prev, slotId]
    );
  };

  const quickBookingEffectivePlayerId = useMemo(() => {
    if (players.some((p) => p.id === quickBookingPlayerId)) return quickBookingPlayerId;
    return effectivePlayerId;
  }, [players, quickBookingPlayerId, effectivePlayerId]);

  const quickBookingCourts: CourtId[] = useMemo(() => {
    if (quickBookingCourtMode === 'BOTH') return ['Court A', 'Court B'];
    return [quickBookingCourtMode];
  }, [quickBookingCourtMode]);

  const quickBookingDates = useMemo(
    () => getMatchingDatesInMonth(quickBookingMonth, quickBookingDays),
    [quickBookingMonth, quickBookingDays]
  );

  const quickBookingPreview = useMemo(() => {
    const existingKeys = new Set(bookings.map((b) => `${b.date}|${b.courtId}|${b.slotId}`));
    const activeMaint = maintenanceTasks.filter((m) => m.status !== 'completed');

    let availableCount = 0;
    let skippedCount = 0;
    let totalFee = 0;

    for (const date of quickBookingDates) {
      for (const courtId of quickBookingCourts) {
        for (const slotId of quickBookingSlots) {
          const isBooked = existingKeys.has(`${date}|${courtId}|${slotId}`);
          const isLocked = activeMaint.some(
            (m) =>
              m.date === date &&
              m.courtId === courtId &&
              (m.slotId === 'ALL_DAY' || m.slotId === slotId)
          );
          if (isBooked || isLocked) {
            skippedCount += 1;
          } else {
            availableCount += 1;
            totalFee += slotPriceMap.get(slotId) ?? 40;
          }
        }
      }
    }

    return { availableCount, skippedCount, totalFee };
  }, [quickBookingDates, quickBookingCourts, quickBookingSlots, bookings, maintenanceTasks, slotPriceMap]);

  const handleConfirmQuickBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    setQuickBookingError(null);

    if (!quickBookingEffectivePlayerId) {
      setQuickBookingError('Please select a registered player.');
      return;
    }
    if (quickBookingDays.length === 0) {
      setQuickBookingError('Please tick at least one day (Monday to Sunday).');
      return;
    }
    if (quickBookingSlots.length === 0) {
      setQuickBookingError('Please select at least one time slot.');
      return;
    }
    if (quickBookingPreview.availableCount === 0) {
      setQuickBookingError(
        'All matching slots in this month are already booked or locked for maintenance.'
      );
      return;
    }

    setIsSubmittingQuickBooking(true);
    try {
      const result = await createRecurringBookings({
        dates: quickBookingDates,
        courts: quickBookingCourts,
        slots: quickBookingSlots,
        playerId: quickBookingEffectivePlayerId,
        notes: quickBookingNotes,
      });

      const playerName =
        players.find((p) => p.id === quickBookingEffectivePlayerId)?.name || 'Player';
      const courtsText =
        quickBookingCourtMode === 'BOTH' ? 'Court A & Court B' : quickBookingCourtMode;

      setShowQuickBookingModal(false);
      setBookingFeedback({
        type: 'success',
        message: `Quick Booking confirmed for ${playerName}: ${result.createdCount} slot${
          result.createdCount === 1 ? '' : 's'
        } booked on ${courtsText} in ${formatReadableMonth(quickBookingMonth)} (${formatMYR(
          result.totalFee
        )})${
          result.skippedCount > 0
            ? ` · ${result.skippedCount} conflicting slot${result.skippedCount === 1 ? '' : 's'} skipped`
            : ''
        }.`,
      });
    } catch (err) {
      setQuickBookingError(
        err instanceof Error ? err.message : 'Failed to complete quick booking.'
      );
    } finally {
      setIsSubmittingQuickBooking(false);
    }
  };

  // Monthly Bookings & Player Rental Ledger Calculations
  const bookingsInSelectedMonth = useMemo(() => {
    return bookings.filter((b) => b.month === selectedMonth);
  }, [bookings, selectedMonth]);

  // Active month targeted by the "Clear Month Data" toggle button
  const activeClearTargetMonth =
    activeTab === 'booking' ? selectedDate.slice(0, 7) : selectedMonth;

  const activeClearTargetCount = useMemo(() => {
    return bookings.filter((b) => b.month === activeClearTargetMonth).length;
  }, [bookings, activeClearTargetMonth]);

  const handleRequestProtectedTab = (tab: 'maintenance' | 'admin' | 'budget') => {
    if (unlockedProtectedTabs[tab]) {
      setActiveTab(tab);
      return;
    }
    setTabPasswordInput('');
    setTabPasswordError(null);
    setPendingUnlockTab(tab);
  };

  const handleVerifyProtectedTabPassword = (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingUnlockTab) return;
    const expectedPassword = getDefaultAdminPasswordDDMMYYYY();
    if (tabPasswordInput.trim() !== expectedPassword) {
      setTabPasswordError('Incorrect password.');
      return;
    }
    const targetTab = pendingUnlockTab;
    setUnlockedProtectedTabs((prev) => ({ ...prev, [targetTab]: true }));
    setActiveTab(targetTab);
    setPendingUnlockTab(null);
    setTabPasswordInput('');
    setTabPasswordError(null);
  };

  const handleVerifyClearMonthPassword = (e: React.FormEvent) => {
    e.preventDefault();
    const expectedPassword = getDefaultAdminPasswordDDMMYYYY();
    if (clearMonthPasswordInput.trim() !== expectedPassword) {
      setClearMonthPasswordError('Incorrect password.');
      return;
    }
    setShowClearMonthPasswordModal(false);
    setClearMonthPasswordInput('');
    setClearMonthPasswordError(null);
    setIsClearMonthUnlocked(true);
    setShowClearMonthToggle(true);
  };

  const openDeleteBookingPasswordModal = (booking: {
    id: string;
    courtId: CourtId;
    slotId: SlotId;
    playerName: string;
  }) => {
    setPendingDeleteBooking({
      id: booking.id,
      courtId: booking.courtId,
      slotId: booking.slotId,
      playerName: booking.playerName,
    });
    setDeleteBookingPasswordInput('');
    setDeleteBookingPasswordError(null);
  };

  const closeDeleteBookingPasswordModal = () => {
    if (isDeletingBooking) return;
    setPendingDeleteBooking(null);
    setDeleteBookingPasswordInput('');
    setDeleteBookingPasswordError(null);
  };

  const handleVerifyDeleteBookingPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!pendingDeleteBooking) return;
    const expectedPassword = getDefaultAdminPasswordDDMMYYYY();
    if (deleteBookingPasswordInput.trim() !== expectedPassword) {
      setDeleteBookingPasswordError('Incorrect password.');
      return;
    }
    setIsDeletingBooking(true);
    try {
      await deleteBooking(pendingDeleteBooking.id);
      setPendingDeleteBooking(null);
      setDeleteBookingPasswordInput('');
      setDeleteBookingPasswordError(null);
    } catch (err) {
      setDeleteBookingPasswordError(
        err instanceof Error ? err.message : 'Failed to remove booking.'
      );
    } finally {
      setIsDeletingBooking(false);
    }
  };

  const handleClearCurrentMonthBookings = async () => {
    setClearMonthFeedback(null);
    if (activeClearTargetCount === 0) {
      setShowClearMonthToggle(false);
      setIsClearMonthUnlocked(false);
      return;
    }
    setIsClearingMonth(true);
    try {
      const deletedCount = await clearBookingsForMonth(activeClearTargetMonth);
      setSelectedSlots([]);
      setShowClearMonthToggle(false);
      setIsClearMonthUnlocked(false);
      setClearMonthFeedback({
        type: 'success',
        message: `Cleared ${deletedCount} booking${deletedCount === 1 ? '' : 's'} for ${formatReadableMonth(activeClearTargetMonth)}.`,
      });
      setTimeout(() => setClearMonthFeedback(null), 4500);
    } catch (err) {
      setClearMonthFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Failed to clear monthly bookings.',
      });
    } finally {
      setIsClearingMonth(false);
    }
  };

  const monthlyBookingPlayers = useMemo(() => {
    const map = new Map<string, string>();
    for (const b of bookingsInSelectedMonth) {
      if (!map.has(b.playerId)) {
        map.set(b.playerId, b.playerName);
      }
    }
    return Array.from(map.entries())
      .map(([playerId, playerName]) => ({ playerId, playerName }))
      .sort((a, b) => a.playerName.localeCompare(b.playerName));
  }, [bookingsInSelectedMonth]);

  const effectiveMonthlyPlayerFilter =
    monthlyPlayerFilter === 'ALL' ||
    monthlyBookingPlayers.some((p) => p.playerId === monthlyPlayerFilter)
      ? monthlyPlayerFilter
      : 'ALL';

  const filteredMonthlyBookings = useMemo(() => {
    const slotOrder = new Map<SlotId, number>(
      DEFAULT_SLOTS.map((s, index) => [s.slotId, index])
    );

    return bookingsInSelectedMonth
      .filter((b) => {
        if (monthlyCourtFilter !== 'ALL' && b.courtId !== monthlyCourtFilter) return false;
        if (monthlyStatusFilter !== 'ALL' && b.status !== monthlyStatusFilter) return false;
        if (effectiveMonthlyPlayerFilter !== 'ALL' && b.playerId !== effectiveMonthlyPlayerFilter) {
          return false;
        }
        return true;
      })
      .sort((a, b) => {
        const dateCmp = a.date.localeCompare(b.date);
        if (dateCmp !== 0) return dateCmp;

        const courtCmp = a.courtId.localeCompare(b.courtId);
        if (courtCmp !== 0) return courtCmp;

        const orderA = slotOrder.get(a.slotId) ?? 99;
        const orderB = slotOrder.get(b.slotId) ?? 99;
        if (orderA !== orderB) return orderA - orderB;

        return a.slotId.localeCompare(b.slotId);
      });
  }, [
    bookingsInSelectedMonth,
    monthlyCourtFilter,
    monthlyStatusFilter,
    effectiveMonthlyPlayerFilter,
  ]);

  interface PlayerMonthlySummary {
    playerId: string;
    playerName: string;
    membershipCode: string;
    membershipType: string;
    totalSlots: number;
    activeSlots: number;
    rainCancelledSlots: number;
    calculatedTotal: number;
    overrideTotal: number; // -1 if none
    finalPayableTotal: number;
    paymentStatus: 'unpaid' | 'paid';
    adminNote: string;
  }

  const monthlyPlayerSummaries = useMemo<PlayerMonthlySummary[]>(() => {
    const map = new Map<string, PlayerMonthlySummary>();

    // Initialize from bookings in selected month
    for (const b of bookingsInSelectedMonth) {
      const playerObj = players.find((p) => p.id === b.playerId);
      const existing = map.get(b.playerId) || {
        playerId: b.playerId,
        playerName: b.playerName,
        membershipCode: playerObj?.membershipCode || 'MBR',
        membershipType: playerObj?.membershipType || 'Member',
        totalSlots: 0,
        activeSlots: 0,
        rainCancelledSlots: 0,
        calculatedTotal: 0,
        overrideTotal: -1,
        finalPayableTotal: 0,
        paymentStatus: 'unpaid' as const,
        adminNote: '',
      };

      existing.totalSlots += 1;
      if (b.status === 'rain_cancelled') {
        existing.rainCancelledSlots += 1;
        // Rain cancellation fee is strictly MYR 0.00
      } else {
        existing.activeSlots += 1;
        existing.calculatedTotal += b.fee;
      }
      map.set(b.playerId, existing);
    }

    // Apply payment status and notes from monthly adjustments for players with bookings this month
    for (const adj of monthlyAdjustments) {
      if (adj.month !== selectedMonth) continue;
      const existing = map.get(adj.playerId);
      if (!existing) continue;
      existing.paymentStatus = adj.paymentStatus;
      existing.adminNote = adj.adminNote;
      map.set(adj.playerId, existing);
    }

    const result = Array.from(map.values()).map((row) => ({
      ...row,
      overrideTotal: -1,
      finalPayableTotal: row.calculatedTotal,
    }));

    result.sort((a, b) => b.finalPayableTotal - a.finalPayableTotal);
    return result;
  }, [bookingsInSelectedMonth, monthlyAdjustments, players, selectedMonth]);

  const monthlyGrandTotalPayable = useMemo(() => {
    return monthlyPlayerSummaries.reduce((acc, r) => acc + r.finalPayableTotal, 0);
  }, [monthlyPlayerSummaries]);

  const monthlyRainWaivedAmount = useMemo(() => {
    return bookingsInSelectedMonth
      .filter((b) => b.status === 'rain_cancelled')
      .reduce((acc, b) => acc + b.standardFee, 0);
  }, [bookingsInSelectedMonth]);

  const openMonthlyRowEditor = (row: PlayerMonthlySummary) => {
    setEditingMonthlyPlayerId(row.playerId);
    setMonthlyNoteInput(row.adminNote);
    setMonthlyPaymentInput(row.paymentStatus);
  };

  const startEditMonthlyRow = (row: PlayerMonthlySummary) => {
    setPendingPasswordPlayerId(row.playerId);
    setAdminPasswordInput('');
    setAdminPasswordError(null);
  };

  const handleVerifyAdminPassword = (e: React.FormEvent) => {
    e.preventDefault();
    const expectedPassword = getDefaultAdminPasswordDDMMYYYY();
    if (adminPasswordInput.trim() !== expectedPassword) {
      setAdminPasswordError('Incorrect admin password.');
      return;
    }
    const targetRow = monthlyPlayerSummaries.find(
      (r) => r.playerId === pendingPasswordPlayerId
    );
    setPendingPasswordPlayerId(null);
    setAdminPasswordInput('');
    setAdminPasswordError(null);
    if (targetRow) {
      openMonthlyRowEditor(targetRow);
    }
  };

  const handleSaveMonthlyOverride = async (row: PlayerMonthlySummary) => {
    await saveMonthlyAdjustment({
      month: selectedMonth,
      playerId: row.playerId,
      playerName: row.playerName,
      overrideTotal: -1,
      paymentStatus: monthlyPaymentInput,
      adminNote: monthlyNoteInput,
    });
    setEditingMonthlyPlayerId(null);
  };

  // Payment Slip Proof-of-Payment Map (supports multiple slips for Guest players) & Modal State
  const monthlyPaymentSlipsMap = useMemo(() => {
    const map = new Map<string, PaymentSlip[]>();
    for (const slip of paymentSlips) {
      if (slip.month === selectedMonth) {
        const list = map.get(slip.playerId) || [];
        list.push(slip);
        map.set(slip.playerId, list);
      }
    }
    const getSortTime = (val: unknown): number => {
      if (val && typeof val === 'object' && 'seconds' in val && typeof (val as { seconds: unknown }).seconds === 'number') {
        return (val as { seconds: number }).seconds;
      }
      return 0;
    };
    for (const [playerId, list] of map.entries()) {
      list.sort((a, b) => {
        const tA = getSortTime(a.createdAt);
        const tB = getSortTime(b.createdAt);
        if (tA !== tB) return tA - tB;
        return a.id.localeCompare(b.id);
      });
      map.set(playerId, list);
    }
    return map;
  }, [paymentSlips, selectedMonth]);

  const [slipModalPlayerId, setSlipModalPlayerId] = useState<string | null>(null);
  const [activeSlipId, setActiveSlipId] = useState<string | null>(null);
  const [slipUploadMode, setSlipUploadMode] = useState<'add' | 'replace'>('add');
  const [loadedSlipFile, setLoadedSlipFile] = useState<PaymentSlipFile | null>(null);
  const [isLoadingSlipFile, setIsLoadingSlipFile] = useState(false);
  const [pendingSlipUpload, setPendingSlipUpload] = useState<{
    fileName: string;
    mimeType: PaymentSlipMimeType;
    imageDataUrl: string;
  } | null>(null);
  const [isCompressingSlip, setIsCompressingSlip] = useState(false);
  const [isUploadingSlip, setIsUploadingSlip] = useState(false);
  const [isDeletingSlip, setIsDeletingSlip] = useState(false);
  const [confirmDeleteSlip, setConfirmDeleteSlip] = useState(false);
  const [slipModalError, setSlipModalError] = useState<string | null>(null);
  const [slipModalSuccess, setSlipModalSuccess] = useState<string | null>(null);

  const slipModalPlayer = useMemo(() => {
    if (!slipModalPlayerId) return null;
    return monthlyPlayerSummaries.find((r) => r.playerId === slipModalPlayerId) || null;
  }, [slipModalPlayerId, monthlyPlayerSummaries]);

  const slipModalSlips = useMemo(() => {
    if (!slipModalPlayerId) return [];
    return monthlyPaymentSlipsMap.get(slipModalPlayerId) || [];
  }, [slipModalPlayerId, monthlyPaymentSlipsMap]);

  const loadSlipFileById = async (slipId: string) => {
    setIsLoadingSlipFile(true);
    setLoadedSlipFile(null);
    setSlipModalError(null);
    try {
      const fileDoc = await getPaymentSlipFile(slipId);
      setLoadedSlipFile(fileDoc);
    } catch (err) {
      setSlipModalError(
        err instanceof Error ? err.message : 'Unable to load payment slip image.'
      );
    } finally {
      setIsLoadingSlipFile(false);
    }
  };

  const openPaymentSlipModal = async (
    row: PlayerMonthlySummary,
    mode: 'view' | 'add' = 'view'
  ) => {
    setSlipModalPlayerId(row.playerId);
    setPendingSlipUpload(null);
    setLoadedSlipFile(null);
    setConfirmDeleteSlip(false);
    setSlipModalError(null);
    setSlipModalSuccess(null);

    const existingSlips = monthlyPaymentSlipsMap.get(row.playerId) || [];
    if (mode === 'add' || existingSlips.length === 0) {
      setActiveSlipId(null);
      setSlipUploadMode('add');
      setIsLoadingSlipFile(false);
      return;
    }

    const firstSlip = existingSlips[0];
    setActiveSlipId(firstSlip.id);
    setSlipUploadMode('replace');
    await loadSlipFileById(firstSlip.id);
  };

  const handleSelectExistingSlipTab = async (slipId: string) => {
    setActiveSlipId(slipId);
    setSlipUploadMode('replace');
    setPendingSlipUpload(null);
    setConfirmDeleteSlip(false);
    setSlipModalError(null);
    setSlipModalSuccess(null);
    await loadSlipFileById(slipId);
  };

  const handleStartAddAnotherSlip = () => {
    setActiveSlipId(null);
    setSlipUploadMode('add');
    setLoadedSlipFile(null);
    setPendingSlipUpload(null);
    setConfirmDeleteSlip(false);
    setSlipModalError(null);
    setSlipModalSuccess(null);
  };

  const closePaymentSlipModal = () => {
    setSlipModalPlayerId(null);
    setActiveSlipId(null);
    setLoadedSlipFile(null);
    setPendingSlipUpload(null);
    setConfirmDeleteSlip(false);
    setSlipModalError(null);
    setSlipModalSuccess(null);
  };

  const handleSelectSlipFile = async (
    file: File | null,
    overrideMode?: 'add' | 'replace'
  ) => {
    if (!file) return;
    if (overrideMode) {
      setSlipUploadMode(overrideMode);
    }
    setSlipModalError(null);
    setSlipModalSuccess(null);
    setConfirmDeleteSlip(false);
    setIsCompressingSlip(true);
    try {
      const prepared = await compressPaymentSlipImage(file);
      setPendingSlipUpload(prepared);
    } catch (err) {
      setSlipModalError(
        err instanceof Error ? err.message : 'Unable to process the selected image.'
      );
    } finally {
      setIsCompressingSlip(false);
    }
  };

  const handleConfirmSlipUpload = async () => {
    if (!slipModalPlayer || !pendingSlipUpload) return;
    setSlipModalError(null);
    setSlipModalSuccess(null);
    setIsUploadingSlip(true);
    try {
      const existingSlips = monthlyPaymentSlipsMap.get(slipModalPlayer.playerId) || [];
      const isReplace = slipUploadMode === 'replace' && Boolean(activeSlipId);
      const savedSlipId = await uploadPaymentSlip({
        month: selectedMonth,
        playerId: slipModalPlayer.playerId,
        playerName: slipModalPlayer.playerName,
        fileName: pendingSlipUpload.fileName,
        mimeType: pendingSlipUpload.mimeType,
        imageDataUrl: pendingSlipUpload.imageDataUrl,
        slipId: isReplace && activeSlipId ? activeSlipId : undefined,
        createNew: !isReplace && existingSlips.length > 0,
      });
      setActiveSlipId(savedSlipId);
      setSlipUploadMode('replace');
      setLoadedSlipFile({
        id: savedSlipId,
        clubId: 'court_club_main',
        month: selectedMonth,
        playerId: slipModalPlayer.playerId,
        fileName: pendingSlipUpload.fileName,
        mimeType: pendingSlipUpload.mimeType,
        imageDataUrl: pendingSlipUpload.imageDataUrl,
        uploadedBy: 'club_shared_sync',
      });
      setPendingSlipUpload(null);
      setSlipModalSuccess('Payment slip uploaded and saved as proof of payment.');
    } catch (err) {
      setSlipModalError(
        err instanceof Error ? err.message : 'Failed to upload payment slip.'
      );
    } finally {
      setIsUploadingSlip(false);
    }
  };

  const handleDeletePaymentSlip = async () => {
    if (!slipModalPlayer || !activeSlipId) return;
    setSlipModalError(null);
    setSlipModalSuccess(null);
    setIsDeletingSlip(true);
    try {
      const deletedId = activeSlipId;
      await deletePaymentSlip(deletedId);
      const remainingSlips = slipModalSlips.filter((s) => s.id !== deletedId);
      setPendingSlipUpload(null);
      setConfirmDeleteSlip(false);
      if (remainingSlips.length > 0) {
        const nextSlip = remainingSlips[0];
        setActiveSlipId(nextSlip.id);
        setSlipUploadMode('replace');
        await loadSlipFileById(nextSlip.id);
      } else {
        setActiveSlipId(null);
        setLoadedSlipFile(null);
        setSlipUploadMode('add');
      }
      setSlipModalSuccess('Payment slip removed.');
    } catch (err) {
      setSlipModalError(
        err instanceof Error ? err.message : 'Failed to remove payment slip.'
      );
    } finally {
      setIsDeletingSlip(false);
    }
  };

  const handleDownloadSlipImage = () => {
    if (!loadedSlipFile || !slipModalPlayer) return;
    const link = document.createElement('a');
    link.href = loadedSlipFile.imageDataUrl;
    const safePlayer = slipModalPlayer.playerName
      .trim()
      .replace(/[^a-zA-Z0-9]+/g, '-')
      .replace(/^-|-$/g, '')
      .toLowerCase();
    const slipIdx = slipModalSlips.findIndex((s) => s.id === loadedSlipFile.id);
    const suffix = slipIdx >= 0 && slipModalSlips.length > 1 ? `-slip${slipIdx + 1}` : '';
    link.download = `payment-slip-${selectedMonth}-${safePlayer || 'player'}${suffix}.jpg`;
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
  };

  // Active player summary for the Receipt Popup Modal
  const receiptPlayerSummary = useMemo(() => {
    if (!receiptPlayerId) return null;
    return monthlyPlayerSummaries.find((r) => r.playerId === receiptPlayerId) || null;
  }, [receiptPlayerId, monthlyPlayerSummaries]);

  const getReceiptNumber = (row: PlayerMonthlySummary): string => {
    const monthDigits = selectedMonth.replace('-', '');
    const codePart = (row.membershipCode || row.playerId.slice(0, 6))
      .replace(/[^a-zA-Z0-9]/g, '')
      .toUpperCase();
    return `KTT-${monthDigits}-${codePart}`;
  };

  const handlePrintReceipt = () => {
    window.print();
  };

  const handleDownloadReceipt = async (row: PlayerMonthlySummary) => {
    setIsDownloadingReceipt(true);
    try {
      const scale = 2;
      const width = 760;
      const hasCustomOverride = row.overrideTotal >= 0;
      const summaryRows: Array<{ label: string; value: string; highlight?: boolean }> = [
        { label: 'Billing Period', value: formatReadableMonth(selectedMonth) },
        { label: 'Active Court Slots Booked', value: `${row.activeSlots} slot${row.activeSlots === 1 ? '' : 's'}` },
        {
          label: 'Rain Cancelled Slots (Waived at MYR 0.00)',
          value: `${row.rainCancelledSlots} slot${row.rainCancelledSlots === 1 ? '' : 's'}`,
        },
        { label: 'Total Monthly Slots Reserved', value: `${row.totalSlots} slot${row.totalSlots === 1 ? '' : 's'}` },
        { label: 'Calculated Court Rental Fee', value: formatMYR(row.calculatedTotal) },
      ];

      if (hasCustomOverride) {
        summaryRows.push({
          label: 'Admin Adjusted Monthly Total',
          value: formatMYR(row.overrideTotal),
          highlight: true,
        });
      }

      const rowHeight = 36;
      const height = 430 + summaryRows.length * rowHeight + (row.adminNote ? 44 : 0);

      const canvas = document.createElement('canvas');
      canvas.width = width * scale;
      canvas.height = height * scale;
      const ctx = canvas.getContext('2d');
      if (!ctx) return;
      ctx.scale(scale, scale);

      // Background
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, width, height);

      // Outer border
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1.5;
      ctx.strokeRect(20, 20, width - 40, height - 40);

      // Top emerald accent bar
      ctx.fillStyle = '#065F46';
      ctx.fillRect(20, 20, width - 40, 8);

      // Load logo if available
      const logoImg = await new Promise<HTMLImageElement | null>((resolve) => {
        const img = new Image();
        img.crossOrigin = 'anonymous';
        img.onload = () => resolve(img);
        img.onerror = () => resolve(null);
        img.src = `${import.meta.env.BASE_URL}assets/aistudio/WhatsApp_Image_2026-11-02_at_06.31.58_20dd0823.jpeg`;
      });

      let textStartX = 48;
      if (logoImg) {
        ctx.save();
        ctx.drawImage(logoImg, 48, 48, 56, 56);
        ctx.strokeStyle = '#E2E8F0';
        ctx.lineWidth = 1;
        ctx.strokeRect(48, 48, 56, 56);
        ctx.restore();
        textStartX = 118;
      }

      // Header text
      ctx.fillStyle = '#022C22';
      ctx.font = 'bold 22px Outfit, sans-serif';
      ctx.fillText('KELAB TENIS TAIPING', textStartX, 69);

      ctx.fillStyle = '#475569';
      ctx.font = '500 12px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Reg. Number : C-PRK-05188', textStartX, 88);

      ctx.fillStyle = '#64748B';
      ctx.font = '600 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('OFFICIAL COURT RENTAL RECEIPT', textStartX, 106);

      // PAID Stamp on top right
      ctx.save();
      ctx.fillStyle = '#ECFDF5';
      ctx.strokeStyle = '#059669';
      ctx.lineWidth = 2;
      ctx.fillRect(width - 165, 52, 115, 42);
      ctx.strokeRect(width - 165, 52, 115, 42);
      ctx.fillStyle = '#065F46';
      ctx.font = 'bold 16px "IBM Plex Mono", monospace';
      ctx.textAlign = 'center';
      ctx.fillText('PAID', width - 107.5, 79);
      ctx.restore();

      // Divider
      ctx.strokeStyle = '#E2E8F0';
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.moveTo(48, 124);
      ctx.lineTo(width - 48, 124);
      ctx.stroke();

      // Metadata block
      const receiptNo = getReceiptNumber(row);
      const issueDate = formatReadableDate(getTodayStr());

      ctx.fillStyle = '#64748B';
      ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('RECEIVED FROM', 48, 150);
      ctx.fillText('MEMBERSHIP', 48, 192);
      ctx.fillText('RECEIPT NO.', 430, 150);
      ctx.fillText('ISSUE DATE', 430, 192);

      ctx.fillStyle = '#0F172A';
      ctx.font = 'bold 14px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(row.playerName, 48, 169);
      ctx.font = '500 13px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(row.membershipType, 48, 211);

      ctx.font = 'bold 13px "IBM Plex Mono", monospace';
      ctx.fillText(receiptNo, 430, 169);
      ctx.font = '600 13px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(issueDate, 430, 211);

      // Summary Table Header
      const tableTop = 236;
      ctx.fillStyle = '#F8FAFC';
      ctx.fillRect(48, tableTop, width - 96, 32);
      ctx.strokeStyle = '#CBD5E1';
      ctx.beginPath();
      ctx.moveTo(48, tableTop);
      ctx.lineTo(width - 48, tableTop);
      ctx.moveTo(48, tableTop + 32);
      ctx.lineTo(width - 48, tableTop + 32);
      ctx.stroke();

      ctx.fillStyle = '#475569';
      ctx.font = 'bold 11px "Plus Jakarta Sans", sans-serif';
      ctx.textAlign = 'left';
      ctx.fillText('MONTHLY RENTAL SUMMARY DESCRIPTION', 62, tableTop + 20);
      ctx.textAlign = 'right';
      ctx.fillText('SUMMARY / AMOUNT', width - 62, tableTop + 20);

      // Summary Rows
      let currentY = tableTop + 32;
      for (const item of summaryRows) {
        ctx.textAlign = 'left';
        ctx.fillStyle = item.highlight ? '#92400E' : '#334155';
        ctx.font = item.highlight
          ? '600 13px "Plus Jakarta Sans", sans-serif'
          : '500 13px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(item.label, 62, currentY + 23);

        ctx.textAlign = 'right';
        ctx.fillStyle = item.highlight ? '#92400E' : '#0F172A';
        ctx.font = '600 13px "IBM Plex Mono", monospace';
        ctx.fillText(item.value, width - 62, currentY + 23);

        currentY += rowHeight;
        ctx.strokeStyle = '#F1F5F9';
        ctx.beginPath();
        ctx.moveTo(48, currentY);
        ctx.lineTo(width - 48, currentY);
        ctx.stroke();
      }

      // Total Amount Paid Box
      const summaryTop = currentY + 18;
      const boxHeight = row.adminNote ? 104 : 74;
      ctx.fillStyle = '#F8FAF8';
      ctx.strokeStyle = '#CBD5E1';
      ctx.lineWidth = 1;
      ctx.fillRect(48, summaryTop, width - 96, boxHeight);
      ctx.strokeRect(48, summaryTop, width - 96, boxHeight);

      ctx.textAlign = 'left';
      ctx.fillStyle = '#065F46';
      ctx.font = 'bold 13px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('TOTAL AMOUNT PAID (MYR)', 66, summaryTop + 34);

      ctx.fillStyle = '#64748B';
      ctx.font = '500 11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText('Payment Status: PAID IN FULL', 66, summaryTop + 54);

      if (row.adminNote) {
        ctx.fillStyle = '#334155';
        ctx.font = 'italic 12px "Plus Jakarta Sans", sans-serif';
        ctx.fillText(`Note: ${row.adminNote}`, 66, summaryTop + 82);
      }

      ctx.textAlign = 'right';
      ctx.fillStyle = '#064E3B';
      ctx.font = 'bold 24px "IBM Plex Mono", monospace';
      ctx.fillText(formatMYR(row.finalPayableTotal), width - 66, summaryTop + 46);

      // Footer note
      ctx.textAlign = 'center';
      ctx.fillStyle = '#64748B';
      ctx.font = '11px "Plus Jakarta Sans", sans-serif';
      ctx.fillText(
        'Thank you for your payment — KELAB TENIS TAIPING Management · Computer-generated official receipt',
        width / 2,
        height - 36
      );

      // Download PNG
      const dataUrl = canvas.toDataURL('image/png');
      const link = document.createElement('a');
      const safePlayerSlug = row.playerName.replace(/[^a-zA-Z0-9_-]/g, '_');
      link.download = `KELAB-TENIS-TAIPING-Receipt-${selectedMonth}-${safePlayerSlug}.png`;
      link.href = dataUrl;
      document.body.appendChild(link);
      link.click();
      document.body.removeChild(link);
    } finally {
      setIsDownloadingReceipt(false);
    }
  };

  const handleSaveBookingFee = async (bookingId: string) => {
    const val = Math.max(0, Number(editingBookingFeeInput) || 0);
    await updateBookingFee(bookingId, val);
    setEditingBookingId(null);
  };

  const handleCreateMaintenance = async (e: React.FormEvent) => {
    e.preventDefault();
    setMaintFeedback(null);
    try {
      await addMaintenanceTask({
        date: maintDate,
        courtId: maintCourt,
        slotId: maintSlot,
        title: maintTitle,
        category: maintCategory,
        technician: maintTechnician,
        cost: Number(maintCost) || 0,
        status: maintStatus,
        notes: maintNotes,
      });
      setMaintTitle('');
      setMaintNotes('');
      setMaintCost('0');
      setMaintFeedback({
        type: 'success',
        message: `Scheduled maintenance on ${maintCourt} (${maintSlot}) for ${formatReadableDate(maintDate)}.`,
      });
    } catch (err) {
      setMaintFeedback({
        type: 'error',
        message: err instanceof Error ? err.message : 'Could not schedule maintenance.',
      });
    }
  };

  const handleSaveSlotRate = async (slotId: SlotId) => {
    const raw = slotFeeDrafts[slotId];
    const current = slotPriceMap.get(slotId) ?? 40;
    const nextFee = raw !== undefined ? Math.max(0, Number(raw) || 0) : current;
    await updateSlotStandardFee(slotId, nextFee);
    setAdminFeedback(`Updated slot ${slotId} standard rental fee to ${formatMYR(nextFee)}.`);
    setTimeout(() => setAdminFeedback(null), 3500);
  };

  const startEditPlayer = (player: { id: string; name: string; membershipType: MembershipType }) => {
    setEditingPlayerId(player.id);
    setEditPlayerName(player.name);
    setEditPlayerType(player.membershipType);
  };

  const handleSavePlayerEdit = async (e: React.FormEvent, playerId: string) => {
    e.preventDefault();
    setIsSavingPlayerEdit(true);
    try {
      await updatePlayer(playerId, editPlayerName, editPlayerType);
      const cleanName = editPlayerName.trim();
      setEditingPlayerId(null);
      setAdminFeedback(`Updated player "${cleanName}" (${editPlayerType}).`);
      setTimeout(() => setAdminFeedback(null), 3500);
    } catch (err) {
      setAdminFeedback(err instanceof Error ? err.message : 'Failed to update player.');
    } finally {
      setIsSavingPlayerEdit(false);
    }
  };

  return (
    <div className="relative z-0 min-h-screen flex flex-col text-slate-900 pb-24 md:pb-0">
      {/* Fullscreen Looping Stadium Background Video */}
      <div
        aria-hidden="true"
        className="fixed inset-0 -z-10 pointer-events-none overflow-hidden bg-slate-950 no-print"
      >
        <video
          autoPlay
          loop
          muted
          playsInline
          preload="auto"
          className="w-full h-full object-cover object-center"
        >
          <source
            src={`${import.meta.env.BASE_URL}assets/aistudio/loop_1796766232519_621ecf5c.webm`}
            type="video/webm"
          />
        </video>
        <div className="absolute inset-0 bg-gradient-to-b from-slate-950/55 via-slate-950/30 to-slate-950/60" />
      </div>

      {/* iOS 27 Liquid Glass Top Bar — Strictly 3 zones separated by gap-4 sm:gap-8 */}
      <header className="md:sticky md:top-0 z-30 ios-glass-chrome">
        <div className="max-w-[1400px] w-full mx-auto flex items-center justify-between gap-4 sm:gap-8 px-4 sm:px-6 h-[64px]">
          {/* Zone 1: Brand icon squircle + single-line wordmark */}
          <a
            href="#booking"
            onClick={(e) => {
              e.preventDefault();
              setActiveTab('booking');
            }}
            className="flex items-center gap-3 text-[17px] sm:text-[19px] font-bold tracking-[-0.02em] text-slate-900 font-display whitespace-nowrap shrink-0"
          >
            <img
              src={`${import.meta.env.BASE_URL}assets/aistudio/WhatsApp_Image_2026-11-02_at_06.31.58_20dd0823.jpeg`}
              alt="Kelab Tenis Taiping Logo"
              referrerPolicy="no-referrer"
              className="w-9 h-9 sm:w-10 sm:h-10 rounded-[12px] object-cover ring-1 ring-slate-900/10 shadow-[0_2px_8px_rgba(15,23,42,0.08)] shrink-0"
            />
            <span className="truncate max-w-[180px] sm:max-w-none">KELAB TENIS TAIPING</span>
          </a>

          {/* Zone 2: 5 clean single-line navigation links */}
          <nav className="hidden md:flex items-center gap-6 text-[15px] font-medium text-[#4E759B]">
            <button
              type="button"
              onClick={() => setActiveTab('booking')}
              className={`py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'booking'
                  ? 'border-[#6B1D2F] text-[#E86320] font-semibold'
                  : 'border-transparent text-[#4E759B] hover:text-[#3B6287] hover:border-[#4E759B]/50'
              }`}
            >
              Court Booking
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('monthly')}
              className={`py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                activeTab === 'monthly'
                  ? 'border-[#6B1D2F] text-[#E86320] font-semibold'
                  : 'border-transparent text-[#4E759B] hover:text-[#3B6287] hover:border-[#4E759B]/50'
              }`}
            >
              Monthly Report
            </button>
            <button
              type="button"
              aria-disabled={!unlockedProtectedTabs.maintenance}
              onClick={() => handleRequestProtectedTab('maintenance')}
              title={
                unlockedProtectedTabs.maintenance
                  ? 'Maintenance'
                  : 'Disabled — click to enter password and enable'
              }
              className={`py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                !unlockedProtectedTabs.maintenance
                  ? 'border-transparent text-[#4E759B]/65 hover:text-[#4E759B]'
                  : activeTab === 'maintenance'
                  ? 'border-[#6B1D2F] text-[#E86320] font-semibold'
                  : 'border-transparent text-[#4E759B] hover:text-[#3B6287] hover:border-[#4E759B]/50'
              }`}
            >
              {!unlockedProtectedTabs.maintenance && <Lock className="w-3.5 h-3.5 shrink-0" />}
              <span>Maintenance</span>
            </button>
            <button
              type="button"
              aria-disabled={!unlockedProtectedTabs.admin}
              onClick={() => handleRequestProtectedTab('admin')}
              title={
                unlockedProtectedTabs.admin
                  ? 'Admin & Rates'
                  : 'Disabled — click to enter password and enable'
              }
              className={`py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                !unlockedProtectedTabs.admin
                  ? 'border-transparent text-[#4E759B]/65 hover:text-[#4E759B]'
                  : activeTab === 'admin'
                  ? 'border-[#6B1D2F] text-[#E86320] font-semibold'
                  : 'border-transparent text-[#4E759B] hover:text-[#3B6287] hover:border-[#4E759B]/50'
              }`}
            >
              {!unlockedProtectedTabs.admin && <Lock className="w-3.5 h-3.5 shrink-0" />}
              <span>Admin & Rates</span>
            </button>
            <button
              type="button"
              aria-disabled={!unlockedProtectedTabs.budget}
              onClick={() => handleRequestProtectedTab('budget')}
              title={
                unlockedProtectedTabs.budget
                  ? 'Budget Report'
                  : 'Locked — click to enter password and view'
              }
              className={`py-2 border-b-2 transition-colors whitespace-nowrap shrink-0 cursor-pointer inline-flex items-center gap-1.5 ${
                !unlockedProtectedTabs.budget
                  ? 'border-transparent text-[#4E759B]/65 hover:text-[#4E759B]'
                  : activeTab === 'budget'
                  ? 'border-[#6B1D2F] text-[#E86320] font-semibold'
                  : 'border-transparent text-[#4E759B] hover:text-[#3B6287] hover:border-[#4E759B]/50'
              }`}
            >
              {!unlockedProtectedTabs.budget && <Lock className="w-3.5 h-3.5 shrink-0" />}
              <span>Budget Report</span>
            </button>
          </nav>

          {/* Zone 3: iOS Dark Mode Toggle Switch */}
          <button
            type="button"
            role="switch"
            aria-checked={darkMode}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            title={darkMode ? 'Dark Mode On — Click for Light Mode' : 'Light Mode — Click for Dark Mode'}
            onClick={() => setDarkMode((prev) => !prev)}
            className={`inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1.5 rounded-full border text-[12px] font-semibold transition-all ios-pressable cursor-pointer shrink-0 min-h-[36px] ${
              darkMode
                ? 'bg-slate-800/90 border-sky-400/35 text-sky-200 hover:bg-slate-800'
                : 'bg-white/70 border-sky-900/15 text-slate-700 hover:bg-white/95'
            }`}
          >
            {darkMode ? (
              <Moon className="w-3.5 h-3.5 text-sky-300 shrink-0" />
            ) : (
              <Sun className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            )}
            <span className="hidden sm:inline whitespace-nowrap">
              {darkMode ? 'Dark' : 'Light'}
            </span>
            <span
              aria-hidden="true"
              className={`w-9 h-5 rounded-full p-0.5 flex items-center transition-colors ${
                darkMode ? 'bg-sky-500 justify-end' : 'bg-slate-300/90 justify-start'
              }`}
            >
              <span className="w-4 h-4 rounded-full bg-white shadow-xs" />
            </span>
          </button>
        </div>
      </header>

      {/* Main Content Container */}
      <main className="flex-1 max-w-[1400px] w-full mx-auto px-3.5 sm:px-6 pt-5 sm:pt-8 pb-8 space-y-6 sm:space-y-8">
        {/* iOS Large Title Header */}
        <div className="px-1 sm:px-0 space-y-1.5">
          <h1 className="text-[26px] sm:text-[34px] font-bold text-white font-display tracking-[-0.03em] leading-[1.15] drop-shadow-[0_2px_12px_rgba(2,6,23,0.72)]">
            {activeTab === 'booking' && 'Court Schedule & Reservations'}
            {activeTab === 'monthly' && 'Monthly Booking And Payment Status'}
            {activeTab === 'maintenance' && 'Court Surface, Maintenance & Event'}
            {activeTab === 'admin' && 'Admin Rates & Player Directory'}
            {activeTab === 'budget' && 'Club Budget Report'}
          </h1>
          <div className="flex flex-wrap items-center gap-x-2 gap-y-2 text-[13px] sm:text-[14px] text-slate-200/90 drop-shadow-[0_1px_6px_rgba(2,6,23,0.75)]">
            <span className="font-semibold text-white">Court A & Court B</span>
            <span aria-hidden="true">·</span>
            <span>7 Daily Slots (0800–2400)</span>
            <span aria-hidden="true">·</span>
            <span>Rain Waiver (MYR 0.00)</span>
            <span aria-hidden="true">·</span>
            <span className="inline-flex items-center gap-1.5 text-white font-medium">
              <Cloud className="w-4 h-4 text-emerald-300 shrink-0" />
              {cloudLoading ? 'Syncing Cloud Ledger...' : 'Real-Time Cloud Sync Active'}
            </span>
            <button
              type="button"
              role="switch"
              aria-checked={isClearMonthUnlocked && showClearMonthToggle}
              aria-disabled={!isClearMonthUnlocked}
              onClick={() => {
                setClearMonthFeedback(null);
                if (!isClearMonthUnlocked) {
                  setClearMonthPasswordInput('');
                  setClearMonthPasswordError(null);
                  setShowClearMonthPasswordModal(true);
                  return;
                }
                setShowClearMonthToggle(false);
                setIsClearMonthUnlocked(false);
              }}
              className={`ml-0 sm:ml-2 inline-flex items-center gap-2 pl-2.5 pr-1.5 py-1 rounded-full border text-[12px] font-semibold transition-all ios-pressable cursor-pointer min-h-[32px] backdrop-blur-md ${
                isClearMonthUnlocked && showClearMonthToggle
                  ? 'bg-rose-600/85 border-rose-300/40 text-white'
                  : 'bg-white/14 border-white/20 text-slate-200/85 hover:text-white hover:bg-white/22 hover:border-white/35'
              }`}
              title={
                isClearMonthUnlocked
                  ? 'Click to lock'
                  : 'Disabled — click to enter password and enable'
              }
            >
              {isClearMonthUnlocked ? (
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
              ) : (
                <Lock className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Clear {formatReadableMonth(activeClearTargetMonth)}</span>
              <span
                aria-hidden="true"
                className={`w-8 h-4.5 rounded-full p-0.5 flex items-center transition-colors ${
                  isClearMonthUnlocked && showClearMonthToggle
                    ? 'bg-rose-950/45 justify-end'
                    : 'bg-white/25 justify-start'
                }`}
              >
                <span className="w-3.5 h-3.5 rounded-full bg-white shadow-xs" />
              </span>
            </button>
          </div>

          <AnimatePresence>
            {isClearMonthUnlocked && showClearMonthToggle && (
              <motion.div
                initial={{ opacity: 0, y: -6 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -6 }}
                transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                className="mt-3 p-4 rounded-[22px] bg-rose-50/90 backdrop-blur-xl border border-rose-500/25 flex flex-wrap items-center justify-between gap-3"
              >
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
                  <div className="text-[13px] text-rose-950">
                    {activeClearTargetCount > 0 ? (
                      <>
                        <span className="font-bold">
                          Clear all {activeClearTargetCount} booking
                          {activeClearTargetCount === 1 ? '' : 's'} for{' '}
                          {formatReadableMonth(activeClearTargetMonth)}?
                        </span>{' '}
                        <span className="text-rose-800">
                          This removes every slot booked in this month and cannot be undone.
                        </span>
                      </>
                    ) : (
                      <span className="font-semibold">
                        No bookings recorded for {formatReadableMonth(activeClearTargetMonth)}.
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      setShowClearMonthToggle(false);
                      setIsClearMonthUnlocked(false);
                    }}
                    className="px-3.5 py-1.5 text-[13px] font-semibold text-slate-700 bg-white/90 hover:bg-white border border-slate-900/10 rounded-full ios-pressable min-h-[36px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    disabled={isClearingMonth || activeClearTargetCount === 0}
                    onClick={handleClearCurrentMonthBookings}
                    className={`px-4 py-1.5 text-[13px] font-semibold rounded-full ios-pressable min-h-[36px] inline-flex items-center gap-1.5 ${
                      activeClearTargetCount > 0 && !isClearingMonth
                        ? 'text-white bg-rose-600 hover:bg-rose-700 shadow-[0_4px_12px_-2px_rgba(225,29,72,0.38)] cursor-pointer'
                        : 'text-slate-400 bg-slate-900/[0.07] cursor-not-allowed'
                    }`}
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    {isClearingMonth
                      ? 'Clearing...'
                      : `Confirm Clear (${activeClearTargetCount})`}
                  </button>
                </div>
              </motion.div>
            )}
          </AnimatePresence>

          {clearMonthFeedback && (
            <div
              className={`mt-2.5 px-4 py-2.5 rounded-[16px] text-[13px] font-medium border backdrop-blur-xl ${
                clearMonthFeedback.type === 'success'
                  ? 'bg-emerald-50/92 border-emerald-400/40 text-emerald-950'
                  : 'bg-rose-50/92 border-rose-400/40 text-rose-900'
              }`}
            >
              {clearMonthFeedback.message}
            </div>
          )}
        </div>

        {/* =====================================================================
            TAB 1: COURT BOOKING (Select User/Add User, Date, Court A/B, Multi-Slot)
           ===================================================================== */}
        {activeTab === 'booking' && (
          <motion.div
            key="tab-booking"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-5 sm:space-y-7"
          >
            <section className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
              {/* Left 5 Cols: iOS Liquid Glass Booking Composer */}
              <div className="lg:col-span-5 ios-glass-panel rounded-[28px] p-5 sm:p-6 space-y-5">
                <div className="flex items-center justify-between gap-3 pb-4 border-b border-slate-900/[0.06]">
                  <div>
                    <h2 className="text-[19px] sm:text-[21px] font-bold tracking-[-0.02em] text-slate-900">
                      1. Reservation Details
                    </h2>
                    <p className="text-[13px] sm:text-[14px] text-slate-500 mt-0.5">
                      Choose a player, date, and tap slots on the schedule.
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowAddUserForm((v) => !v)}
                    className="inline-flex items-center gap-1.5 px-3.5 py-2 text-[13px] font-semibold text-emerald-800 bg-emerald-600/10 hover:bg-emerald-600/16 rounded-full ios-pressable whitespace-nowrap shrink-0 min-h-[40px] cursor-pointer"
                  >
                    <UserPlus className="w-4 h-4" />
                    {showAddUserForm ? 'Close' : 'Add User'}
                  </button>
                </div>

                {/* Inline Add New User Inset Panel */}
                <AnimatePresence initial={false}>
                  {showAddUserForm && (
                    <motion.form
                      initial={{ opacity: 0, y: -6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -6 }}
                      transition={{ duration: 0.16, ease: [0.16, 1, 0.3, 1] }}
                      onSubmit={handleCreatePlayer}
                      className="p-4 bg-slate-900/[0.032] border border-slate-900/[0.06] rounded-[22px] space-y-3.5"
                    >
                      <div className="flex items-center justify-between">
                        <span className="text-[15px] font-bold text-slate-900">
                          Register New Player
                        </span>
                        <button
                          type="button"
                          onClick={() => setShowAddUserForm(false)}
                          className="w-8 h-8 rounded-full bg-slate-900/[0.06] hover:bg-slate-900/[0.1] flex items-center justify-center text-slate-600 ios-pressable"
                          aria-label="Close form"
                        >
                          <X className="w-4 h-4" />
                        </button>
                      </div>
                      <div className="space-y-1.5">
                        <label className="block text-[13px] font-semibold text-slate-700">
                          Full Name
                        </label>
                        <input
                          type="text"
                          required
                          maxLength={80}
                          value={newUserName}
                          onChange={(e) => setNewUserName(e.target.value)}
                          placeholder="e.g. Dato' Hafiz Ibrahim"
                          className="w-full px-3.5 py-2.5 text-[15px] ios-field rounded-[14px] min-h-[46px]"
                        />
                      </div>
                      <div className="space-y-1">
                        <label className="block text-[13px] font-semibold text-slate-700">
                          Category
                        </label>
                        <select
                          value={newUserType}
                          onChange={(e) => setNewUserType(e.target.value as MembershipType)}
                          className="w-full px-3.5 py-2.5 text-[15px] ios-field rounded-[14px] min-h-[46px]"
                        >
                          <option value="Team">Team</option>
                          <option value="Coach">Coach</option>
                          <option value="Member">Member</option>
                          <option value="Guest">Guest</option>
                        </select>
                      </div>
                      <button
                        type="submit"
                        className="w-full py-2.5 px-4 text-[15px] font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-full ios-pressable shadow-[0_4px_14px_-2px_rgba(4,120,87,0.3)] min-h-[46px] cursor-pointer"
                      >
                        Save & Select User
                      </button>
                    </motion.form>
                  )}
                </AnimatePresence>

                {/* Player Selector */}
                <div className="space-y-1.5">
                  <label
                    htmlFor="booking-player-select"
                    className="block text-[13px] font-semibold text-slate-600"
                  >
                    Person Booking
                  </label>
                  <select
                    id="booking-player-select"
                    value={effectivePlayerId}
                    onChange={(e) => setSelectedPlayerId(e.target.value)}
                    className="w-full px-4 py-3 text-[16px] font-semibold text-slate-900 ios-field rounded-[16px] min-h-[50px]"
                  >
                    {players.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name} ({p.membershipType})
                      </option>
                    ))}
                  </select>
                </div>

                {/* Date Selector + iOS 7-Day Strip */}
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <label
                      htmlFor="booking-date-input"
                      className="block text-[13px] font-semibold text-slate-600"
                    >
                      Booking Date
                    </label>
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate(getTodayStr());
                        setSelectedSlots([]);
                      }}
                      className="text-[13px] font-semibold text-emerald-700 hover:text-emerald-800 py-1 cursor-pointer"
                    >
                      Jump to Today
                    </button>
                  </div>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate((d) => addDays(d, -1));
                        setSelectedSlots([]);
                      }}
                      className="w-11 h-11 rounded-full bg-slate-900/[0.045] hover:bg-slate-900/[0.08] text-slate-700 flex items-center justify-center ios-pressable shrink-0 cursor-pointer"
                      aria-label="Previous day"
                    >
                      <ChevronLeft className="w-5 h-5" />
                    </button>
                    <input
                      id="booking-date-input"
                      type="date"
                      value={selectedDate}
                      onChange={(e) => {
                        if (e.target.value) {
                          setSelectedDate(e.target.value);
                          setSelectedSlots([]);
                        }
                      }}
                      className="flex-1 px-4 py-2.5 text-[16px] font-mono font-semibold text-slate-900 ios-field rounded-[16px] min-h-[46px]"
                    />
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedDate((d) => addDays(d, 1));
                        setSelectedSlots([]);
                      }}
                      className="w-11 h-11 rounded-full bg-slate-900/[0.045] hover:bg-slate-900/[0.08] text-slate-700 flex items-center justify-center ios-pressable shrink-0 cursor-pointer"
                      aria-label="Next day"
                    >
                      <ChevronRight className="w-5 h-5" />
                    </button>
                  </div>

                  {/* Quick 7-day selector strip */}
                  <div className="grid grid-cols-7 gap-1.5 pt-0.5">
                    {weekDays.map((dStr) => {
                      const isSelected = dStr === selectedDate;
                      const dayNum = dStr.slice(8, 10);
                      const [y, m, d] = dStr.split('-').map(Number);
                      const shortDow = new Date(y, m - 1, d).toLocaleDateString('en-US', {
                        weekday: 'short',
                      });
                      return (
                        <button
                          key={dStr}
                          type="button"
                          onClick={() => {
                            setSelectedDate(dStr);
                            setSelectedSlots([]);
                          }}
                          className={`py-2 px-1 rounded-[18px] text-center ios-pressable min-h-[58px] flex flex-col items-center justify-center gap-0.5 cursor-pointer ${
                            isSelected
                              ? 'bg-emerald-700 text-white font-bold shadow-[0_6px_16px_-4px_rgba(4,120,87,0.45)]'
                              : 'bg-slate-900/[0.04] text-slate-600 hover:bg-slate-900/[0.075] hover:text-slate-900 font-medium'
                          }`}
                        >
                          <span className="text-[11px] opacity-85">{shortDow}</span>
                          <span className="text-[15px] font-mono font-bold tabular-nums">
                            {dayNum}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Multi-Court & Multi-Slot Selection Summary (Inset Grouped List) */}
                <div className="p-4 bg-slate-900/[0.032] border border-slate-900/[0.055] rounded-[22px] space-y-3">
                  <div className="flex items-center justify-between text-[14px]">
                    <span className="font-semibold text-slate-800">Selected Slots</span>
                    <div className="flex items-center gap-2.5">
                      <span className="font-mono font-semibold tabular-nums text-slate-600">
                        {selectedSlots.length} slot{selectedSlots.length === 1 ? '' : 's'}
                      </span>
                      {selectedSlots.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setSelectedSlots([])}
                          className="text-[13px] font-semibold text-rose-600 hover:text-rose-700 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  {selectedSlots.length === 0 ? (
                    <p className="text-[13px] sm:text-[14px] text-slate-500 leading-relaxed">
                      Tap available slots on Court A or Court B to reserve them together for{' '}
                      {formatReadableDate(selectedDate)}.
                    </p>
                  ) : (
                    <div className="bg-white/85 rounded-[16px] border border-slate-900/[0.06] divide-y divide-slate-900/[0.06] max-h-56 overflow-y-auto">
                      {selectedSlots.map(({ courtId, slotId }) => (
                        <div
                          key={`${courtId}_${slotId}`}
                          className="flex items-center justify-between text-[14px] px-3.5 py-2.5"
                        >
                          <div className="flex items-center gap-2">
                            <span className="font-semibold text-slate-900">{courtId}</span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="font-mono font-medium text-slate-700">
                              {slotId} hrs
                            </span>
                          </div>
                          <div className="flex items-center gap-2.5">
                            <span className="font-mono font-semibold tabular-nums text-slate-900">
                              {formatMYR(slotPriceMap.get(slotId) ?? 40)}
                            </span>
                            <button
                              type="button"
                              onClick={() => handleToggleSlot(courtId, slotId)}
                              className="w-7 h-7 rounded-full bg-slate-900/[0.05] hover:bg-rose-500/15 text-slate-500 hover:text-rose-600 flex items-center justify-center ios-pressable cursor-pointer"
                              aria-label={`Remove ${courtId} slot ${slotId}`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="pt-2.5 border-t border-slate-900/[0.06] flex items-center justify-between">
                    <span className="text-[14px] font-semibold text-slate-700">
                      Estimated Rental Total
                    </span>
                    <span className="text-[19px] font-bold font-mono tabular-nums text-emerald-800">
                      {formatMYR(selectedSlotsTotalFee)}
                    </span>
                  </div>
                </div>

                {/* Optional Booking Remarks */}
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-semibold text-slate-600">
                    Booking Notes (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={bookingNotes}
                    onChange={(e) => setBookingNotes(e.target.value)}
                    placeholder="e.g. Coaching session, club ladder match"
                    className="w-full px-4 py-3 text-[15px] ios-field rounded-[16px] min-h-[48px]"
                  />
                </div>

                {/* Feedback Banner */}
                {bookingFeedback && (
                  <div
                    className={`px-4 py-3 rounded-[18px] text-[14px] font-medium border ${
                      bookingFeedback.type === 'success'
                        ? 'bg-emerald-500/10 border-emerald-600/20 text-emerald-900'
                        : 'bg-rose-500/10 border-rose-500/20 text-rose-800'
                    }`}
                  >
                    {bookingFeedback.message}
                  </div>
                )}

                {/* Confirm Multi-Slot Booking CTA */}
                <button
                  type="button"
                  onClick={handleConfirmBooking}
                  disabled={selectedSlots.length === 0}
                  className={`w-full py-3.5 px-5 text-[16px] font-semibold rounded-full ios-pressable flex items-center justify-center gap-2 min-h-[54px] ${
                    selectedSlots.length > 0
                      ? 'bg-emerald-700 text-white hover:bg-emerald-600 cursor-pointer shadow-[0_8px_22px_-4px_rgba(4,120,87,0.42)]'
                      : 'bg-slate-900/[0.07] text-slate-400 cursor-not-allowed'
                  }`}
                >
                  <Check className="w-5 h-5 shrink-0" />
                  <span className="truncate">
                    {selectedSlots.length > 0
                      ? `Confirm ${selectedSlots.length} Slot${selectedSlots.length > 1 ? 's' : ''} · ${formatMYR(selectedSlotsTotalFee)}`
                      : 'Tap Slots on Court A / B to Book'}
                  </span>
                </button>

                {/* Quick Booking (Monthly Repeating) Trigger */}
                <button
                  type="button"
                  onClick={openQuickBookingModal}
                  className="w-full py-3 px-5 text-[15px] font-semibold text-emerald-900 bg-emerald-600/12 hover:bg-emerald-600/18 border border-emerald-600/20 rounded-full ios-pressable flex items-center justify-center gap-2 min-h-[48px] cursor-pointer"
                >
                  <Repeat className="w-4 h-4 shrink-0" />
                  <span>Quick Booking ( Same Slot - Every Week )</span>
                </button>
              </div>

              {/* Right 7 Cols: Side-by-Side Court A & Court B Slot Matrix */}
              <div className="lg:col-span-7">
                <div className="ios-glass-panel rounded-[28px] p-5 sm:p-6 space-y-5">
                  <div className="flex flex-wrap items-center justify-between gap-3 pb-4 border-b border-slate-900/[0.06]">
                    <div>
                      <h2 className="text-[19px] sm:text-[21px] font-bold tracking-[-0.02em] text-slate-900">
                        2. Court A & Court B — {formatReadableDate(selectedDate)}
                      </h2>
                      <p className="text-[13px] sm:text-[14px] text-slate-500 mt-0.5">
                        Tap available slots to select. Booked slots prevent double reservations.
                      </p>
                    </div>
                    <div className="flex items-center gap-1.5 text-[14px] font-semibold text-slate-600 font-mono tabular-nums">
                      <Calendar className="w-4 h-4 text-emerald-700" />
                      <span>{formatDDMMYYYY(selectedDate)}</span>
                    </div>
                  </div>

                  {/* Side-by-Side Court A and Court B Columns */}
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                    {COURTS.map((courtId) => {
                      const courtSelectedCount = selectedSlots.filter(
                        (s) => s.courtId === courtId
                      ).length;
                      return (
                        <div key={courtId} className="space-y-3">
                          <div className="flex items-baseline justify-between pb-2 border-b border-slate-900/[0.08]">
                            <span className="text-[20px] font-bold tracking-[-0.02em] text-slate-900 font-display">
                              {courtId}
                            </span>
                            <span className="text-[13px] font-mono font-medium text-slate-500 tabular-nums">
                              {courtSelectedCount > 0
                                ? `${courtSelectedCount} selected`
                                : 'Tap slots below'}
                            </span>
                          </div>

                          <div className="space-y-2.5">
                            {DEFAULT_SLOTS.map((slot) => {
                              const slotFee = slotPriceMap.get(slot.slotId) ?? slot.fee;
                              const existingBooking = bookingsForSelectedDate.find(
                                (b) => b.courtId === courtId && b.slotId === slot.slotId
                              );
                              const maintBlock = maintenanceForSelectedDate.find(
                                (m) =>
                                  m.courtId === courtId &&
                                  (m.slotId === 'ALL_DAY' || m.slotId === slot.slotId)
                              );
                              const isSelected = selectedSlots.some(
                                (s) => s.courtId === courtId && s.slotId === slot.slotId
                              );

                              // Case 1: Blocked by Maintenance
                              if (maintBlock) {
                                return (
                                  <div
                                    key={slot.slotId}
                                    className="p-4 rounded-[20px] border border-amber-300/70 bg-amber-50/85 space-y-1.5"
                                  >
                                    <div className="flex items-center justify-between">
                                      <span className="text-[15px] font-mono font-bold text-slate-900 tabular-nums">
                                        {slot.slotId} hrs
                                      </span>
                                      <span className="text-[13px] font-semibold text-amber-800">
                                        Maintenance Lock
                                      </span>
                                    </div>
                                    <p className="text-[15px] text-amber-950 font-semibold">
                                      {maintBlock.title}
                                    </p>
                                    <div className="text-[13px] text-amber-800/90">
                                      {maintBlock.category} · {maintBlock.technician}
                                    </div>
                                  </div>
                                );
                              }

                              // Case 2: Already Booked (Active or Rain Cancelled)
                              if (existingBooking) {
                                const isRain = existingBooking.status === 'rain_cancelled';
                                return (
                                  <div
                                    key={slot.slotId}
                                    className={`p-4 rounded-[20px] border transition-colors space-y-2.5 ${
                                      isRain
                                        ? 'border-sky-200/90 bg-sky-50/85'
                                        : 'border-[#6B1D2F]/25 bg-[#EED5DC]/90'
                                    }`}
                                  >
                                    <div className="flex items-center justify-between gap-2">
                                      <div className="flex items-center gap-2 text-[14px] min-w-0">
                                        <span className="font-mono font-bold text-slate-900 tabular-nums whitespace-nowrap">
                                          {slot.slotId}
                                        </span>
                                        <span aria-hidden="true" className="text-slate-300">
                                          ·
                                        </span>
                                        <span
                                          className={`truncate font-semibold ${
                                            isRain ? 'text-sky-700' : 'text-rose-700'
                                          }`}
                                        >
                                          {isRain ? 'Session Cancelled' : 'Booked'}
                                        </span>
                                      </div>

                                      <div className="text-right font-mono text-[14px] tabular-nums whitespace-nowrap shrink-0">
                                        <span
                                          className={
                                            isRain
                                              ? 'font-bold text-sky-900'
                                              : 'font-bold text-slate-900'
                                          }
                                        >
                                          {isRain ? 'MYR 0.00' : formatMYR(existingBooking.fee)}
                                        </span>
                                      </div>
                                    </div>

                                    <div className="text-[17px] font-bold tracking-[-0.01em] text-slate-900 truncate">
                                      {existingBooking.playerName}
                                    </div>

                                    <div
                                      className={`pt-2.5 border-t flex items-center justify-between gap-2 ${
                                        isRain ? 'border-sky-900/[0.08]' : 'border-rose-900/[0.08]'
                                      }`}
                                    >
                                      <button
                                        type="button"
                                        onClick={() =>
                                          toggleRainCancellation(existingBooking.id)
                                        }
                                        className={`inline-flex items-center gap-1.5 px-3.5 py-2 rounded-full text-[13px] font-semibold ios-pressable whitespace-nowrap min-h-[40px] cursor-pointer ${
                                          isRain
                                            ? 'bg-white/90 text-slate-800 border border-slate-900/10 hover:bg-white'
                                            : 'bg-sky-600/12 text-sky-900 hover:bg-sky-600/20'
                                        }`}
                                      >
                                        {isRain ? (
                                          <>
                                            <RotateCcw className="w-3.5 h-3.5" />
                                            Restore ({formatMYR(existingBooking.standardFee)})
                                          </>
                                        ) : (
                                          <>
                                            <CloudRain className="w-3.5 h-3.5" />
                                            Rain - MYR0
                                          </>
                                        )}
                                      </button>

                                      <button
                                        type="button"
                                        onClick={() => openDeleteBookingPasswordModal(existingBooking)}
                                        className="inline-flex items-center gap-1.5 px-3 py-2 text-[13px] font-semibold text-slate-500 hover:text-rose-700 rounded-full hover:bg-rose-500/10 ios-pressable min-h-[40px] cursor-pointer"
                                        title="Remove booking and free slot"
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                        Remove
                                      </button>
                                    </div>
                                  </div>
                                );
                              }

                              // Case 3: Available Slot (Tactile iOS 27 Selectable Tile)
                              return (
                                <button
                                  key={slot.slotId}
                                  type="button"
                                  onClick={() => handleToggleSlot(courtId, slot.slotId)}
                                  className={`w-full text-left p-4 rounded-[20px] border ios-pressable flex items-center justify-between gap-3 cursor-pointer min-h-[70px] ${
                                    isSelected
                                      ? 'border-emerald-600/75 bg-emerald-500/[0.09] ring-2 ring-emerald-600/15'
                                      : 'border-slate-900/[0.07] bg-white/85 hover:bg-white hover:border-slate-900/[0.14]'
                                  }`}
                                >
                                  <div className="space-y-0.5">
                                    <div className="flex items-center gap-2">
                                      <span className="text-[16px] font-mono font-bold text-slate-900 tabular-nums">
                                        {slot.slotId}
                                      </span>
                                      <span aria-hidden="true" className="text-slate-300">
                                        ·
                                      </span>
                                      <span className="text-[13px] font-medium text-slate-500">
                                        {slot.hours} hrs
                                      </span>
                                    </div>
                                    <div
                                      className={`text-[13px] font-semibold ${
                                        isSelected ? 'text-emerald-800' : 'text-emerald-700/90'
                                      }`}
                                    >
                                      {isSelected ? 'Selected' : 'Available'}
                                    </div>
                                  </div>

                                  <div className="flex items-center gap-3 shrink-0">
                                    <span className="text-[16px] font-mono font-bold text-slate-900 tabular-nums">
                                      {formatMYR(slotFee)}
                                    </span>
                                    <div
                                      className={`w-6 h-6 rounded-full flex items-center justify-center border-2 transition-colors ${
                                        isSelected
                                          ? 'bg-emerald-700 border-emerald-700 text-white shadow-xs'
                                          : 'border-slate-300 bg-white/80'
                                      }`}
                                    >
                                      {isSelected && <Check className="w-3.5 h-3.5 stroke-[3]" />}
                                    </div>
                                  </div>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              </div>
            </section>
          </motion.div>
        )}

        {/* =====================================================================
            TAB 2: MONTHLY LEDGER (Monthly Bookings List + Monthly Rental Totals)
           ===================================================================== */}
        {activeTab === 'monthly' && (
          <motion.div
            key="tab-monthly"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-5 sm:space-y-7"
          >
            {/* Month Selector & Summary Metrics */}
            <div className="ios-glass-panel rounded-[28px] p-5 sm:p-6">
              <div className="flex flex-wrap items-center justify-between gap-5">
                <div className="flex flex-wrap items-center gap-3">
                  <button
                    type="button"
                    onClick={() => setSelectedMonth((m) => addMonths(m, -1))}
                    className="w-11 h-11 rounded-full bg-slate-900/[0.045] hover:bg-slate-900/[0.08] text-slate-700 flex items-center justify-center ios-pressable cursor-pointer"
                    aria-label="Previous month"
                  >
                    <ChevronLeft className="w-5 h-5" />
                  </button>
                  <div>
                    <div className="text-[12px] font-semibold text-slate-500">
                      Selected Billing Month
                    </div>
                    <div className="text-[20px] sm:text-[23px] font-bold font-display tracking-[-0.02em] text-slate-900">
                      {formatReadableMonth(selectedMonth)}
                    </div>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedMonth((m) => addMonths(m, 1))}
                    className="w-11 h-11 rounded-full bg-slate-900/[0.045] hover:bg-slate-900/[0.08] text-slate-700 flex items-center justify-center ios-pressable cursor-pointer"
                    aria-label="Next month"
                  >
                    <ChevronRight className="w-5 h-5" />
                  </button>
                  <input
                    type="month"
                    value={selectedMonth}
                    onChange={(e) => {
                      if (e.target.value) setSelectedMonth(e.target.value);
                    }}
                    className="px-3.5 py-2 text-[14px] font-mono font-semibold text-slate-900 ios-field rounded-[14px] min-h-[44px]"
                  />
                </div>

                {/* Monthly Summary KPIs */}
                <div className="grid grid-cols-1 sm:grid-cols-3 gap-4 sm:gap-8 w-full lg:w-auto pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-900/[0.06]">
                  <div>
                    <div className="text-[12px] font-semibold text-slate-500">Monthly Bookings</div>
                    <div className="text-[20px] sm:text-[22px] font-bold font-mono tabular-nums text-slate-900 mt-0.5">
                      {bookingsInSelectedMonth.length} slots
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] font-semibold text-slate-500">
                      Rain Waived (MYR 0.00)
                    </div>
                    <div className="text-[20px] sm:text-[22px] font-bold font-mono tabular-nums text-sky-700 mt-0.5">
                      {
                        bookingsInSelectedMonth.filter((b) => b.status === 'rain_cancelled')
                          .length
                      }{' '}
                      slots{' '}
                      <span className="text-[13px] font-medium text-sky-700/80">
                        ({formatMYR(monthlyRainWaivedAmount)})
                      </span>
                    </div>
                  </div>
                  <div>
                    <div className="text-[12px] font-semibold text-slate-500">
                      Total Monthly Rental
                    </div>
                    <div className="text-[20px] sm:text-[22px] font-bold font-mono tabular-nums text-emerald-800 mt-0.5">
                      {formatMYR(monthlyGrandTotalPayable)}
                    </div>
                  </div>
                </div>
              </div>
            </div>

            {/* Section 1: Total Amount to Pay for Each Rental / Player Monthly */}
            <section className="ios-glass-panel rounded-[28px] overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-slate-900/[0.06] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-[19px] sm:text-[21px] font-bold tracking-[-0.02em] text-slate-900">
                    Monthly Rental Summary per Player — {formatReadableMonth(selectedMonth)}
                  </h2>
                  <p className="text-[13px] sm:text-[14px] text-slate-500 mt-0.5">
                    Rain-cancelled bookings automatically compute at MYR 0.00. Monthly total always matches the calculated total.
                  </p>
                </div>
              </div>

              {monthlyPlayerSummaries.length === 0 ? (
                <div className="p-10 text-center space-y-3.5">
                  <p className="text-[15px] text-slate-500">
                    No court rentals recorded for {formatReadableMonth(selectedMonth)}.
                  </p>
                  <button
                    type="button"
                    onClick={() => setActiveTab('booking')}
                    className="px-5 py-2.5 text-[14px] font-semibold text-white bg-emerald-700 rounded-full hover:bg-emerald-600 ios-pressable shadow-[0_4px_14px_-2px_rgba(4,120,87,0.3)] min-h-[44px] cursor-pointer"
                  >
                    Create First Booking
                  </button>
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-900/[0.06] bg-slate-900/[0.025] text-[12px] font-semibold text-slate-500">
                        <th className="py-3.5 px-4 sm:px-5">Player</th>
                        <th className="py-3.5 px-4 text-right">Active</th>
                        <th className="py-3.5 px-4 text-right">Rain Waived</th>
                        <th className="py-3.5 px-4 text-right">Calculated</th>
                        <th className="py-3.5 px-4 text-right">Monthly Total</th>
                        <th className="py-3.5 px-4">Status & Note</th>
                        <th className="py-3.5 px-4 sm:px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/[0.06] text-[15px]">
                      {monthlyPlayerSummaries.map((row) => {
                        const isEditing = editingMonthlyPlayerId === row.playerId;

                        return (
                          <tr
                            key={row.playerId}
                            className="odd:bg-white/45 even:bg-slate-900/[0.04] hover:bg-emerald-500/[0.07] transition-colors"
                          >
                            <td className="py-2 px-4 sm:px-5">
                              <div className="font-semibold text-[15px] text-slate-900">
                                {row.playerName}
                              </div>
                            </td>
                            <td className="py-2 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                              {row.activeSlots}
                            </td>
                            <td className="py-2 px-4 text-right font-mono font-semibold tabular-nums text-sky-700">
                              {row.rainCancelledSlots}
                            </td>
                            <td className="py-2 px-4 text-right font-mono font-medium tabular-nums text-slate-600">
                              {formatMYR(row.calculatedTotal)}
                            </td>
                            <td className="py-2 px-4 text-right font-mono tabular-nums">
                              <div>
                                <span className="text-[16px] font-bold text-emerald-900">
                                  {formatMYR(row.finalPayableTotal)}
                                </span>
                              </div>
                            </td>
                            <td className="py-2 px-4">
                              {isEditing ? (
                                <div className="flex flex-col sm:flex-row gap-2">
                                  <select
                                    value={monthlyPaymentInput}
                                    onChange={(e) =>
                                      setMonthlyPaymentInput(
                                        e.target.value as 'unpaid' | 'paid'
                                      )
                                    }
                                    className="px-2.5 py-1 text-[13px] ios-field rounded-[10px] min-h-[30px]"
                                  >
                                    <option value="unpaid">Unpaid</option>
                                    <option value="paid">Paid</option>
                                  </select>
                                  <input
                                    type="text"
                                    maxLength={200}
                                    value={monthlyNoteInput}
                                    onChange={(e) => setMonthlyNoteInput(e.target.value)}
                                    placeholder="Payment note..."
                                    className="px-2.5 py-1 text-[13px] ios-field rounded-[10px] flex-1 min-h-[30px]"
                                  />
                                </div>
                              ) : (
                                <div className="flex flex-wrap items-center gap-2 text-[13px] text-slate-600">
                                  <span
                                    className={
                                      row.paymentStatus === 'paid'
                                        ? 'font-semibold uppercase text-emerald-700'
                                        : 'font-semibold uppercase text-amber-700'
                                    }
                                  >
                                    {row.paymentStatus === 'paid' ? 'PAID' : 'UNPAID'}
                                  </span>
                                  {row.adminNote && (
                                    <>
                                      <span aria-hidden="true">·</span>
                                      <span className="text-slate-600">{row.adminNote}</span>
                                    </>
                                  )}
                                </div>
                              )}
                            </td>
                            <td className="py-2 px-4 sm:px-5 text-right whitespace-nowrap">
                              {isEditing ? (
                                <div className="inline-flex items-center gap-2">
                                  <button
                                    type="button"
                                    onClick={() => handleSaveMonthlyOverride(row)}
                                    className="px-3.5 py-1 text-[13px] font-semibold text-white bg-emerald-700 rounded-full hover:bg-emerald-600 ios-pressable min-h-[30px] cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingMonthlyPlayerId(null)}
                                    className="px-2.5 py-1 text-[13px] font-medium text-slate-500 hover:text-slate-900 min-h-[30px] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : (
                                <div className="inline-flex items-center justify-end gap-2">
                                  {row.paymentStatus === 'paid' && (
                                    <button
                                      type="button"
                                      onClick={() => setReceiptPlayerId(row.playerId)}
                                      className="inline-flex items-center gap-1.5 px-3 py-1 text-[13px] font-semibold text-emerald-800 bg-emerald-600/12 hover:bg-emerald-600/18 rounded-full ios-pressable min-h-[30px] cursor-pointer"
                                    >
                                      <FileText className="w-3.5 h-3.5" />
                                      View Receipt
                                    </button>
                                  )}
                                  {(() => {
                                    const playerSlips =
                                      monthlyPaymentSlipsMap.get(row.playerId) || [];
                                    const isGuestPlayer = row.membershipType === 'Guest';
                                    return (
                                      <div className="inline-flex items-center gap-1">
                                        {playerSlips.length > 0 ? (
                                          <button
                                            type="button"
                                            onClick={() => openPaymentSlipModal(row, 'view')}
                                            className="inline-flex items-center gap-1.5 px-3 py-1 text-[13px] font-semibold text-sky-800 bg-sky-500/14 hover:bg-sky-500/22 ring-1 ring-sky-600/20 rounded-full ios-pressable min-h-[30px] cursor-pointer"
                                          >
                                            <ImageIcon className="w-3.5 h-3.5" />
                                            {playerSlips.length > 1
                                              ? `View Payment Slips (${playerSlips.length})`
                                              : 'View Payment Slip'}
                                          </button>
                                        ) : (
                                          <button
                                            type="button"
                                            onClick={() => openPaymentSlipModal(row, 'add')}
                                            className="inline-flex items-center gap-1.5 px-3 py-1 text-[13px] font-semibold text-sky-800 bg-sky-500/12 hover:bg-sky-500/20 rounded-full ios-pressable min-h-[30px] cursor-pointer"
                                          >
                                            <Upload className="w-3.5 h-3.5" />
                                            Upload Payment Slip
                                          </button>
                                        )}
                                        {isGuestPlayer && (
                                          <button
                                            type="button"
                                            onClick={() => openPaymentSlipModal(row, 'add')}
                                            title="Upload another payment slip"
                                            aria-label={`Upload another payment slip for ${row.playerName}`}
                                            className="inline-flex items-center justify-center w-[30px] h-[30px] text-sky-800 bg-sky-500/14 hover:bg-sky-500/24 ring-1 ring-sky-600/25 rounded-full ios-pressable cursor-pointer shrink-0"
                                          >
                                            <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                                          </button>
                                        )}
                                      </div>
                                    );
                                  })()}
                                  <button
                                    type="button"
                                    onClick={() => startEditMonthlyRow(row)}
                                    className="inline-flex items-center gap-1.5 px-3 py-1 text-[13px] font-semibold text-slate-700 bg-slate-900/[0.055] hover:bg-slate-900/[0.1] rounded-full ios-pressable min-h-[30px] cursor-pointer"
                                  >
                                    <Edit3 className="w-3.5 h-3.5" />
                                    Process Payment
                                  </button>
                                </div>
                              )}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>

            {/* Section 2: Detailed List of Bookings Per Month */}
            <section className="ios-glass-panel rounded-[28px] overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-slate-900/[0.06] flex flex-wrap items-center justify-between gap-4">
                <div>
                  <h2 className="text-[19px] sm:text-[21px] font-bold tracking-[-0.02em] text-slate-900">
                    Detailed Monthly Booking List — {formatReadableMonth(selectedMonth)}
                  </h2>
                  <p className="text-[13px] sm:text-[14px] text-slate-500 mt-0.5">
                    Every slot across Court A and Court B, including rain waivers and individual fee edits.
                  </p>
                </div>

                {/* Authentic iOS 27 Segmented Filter Controls */}
                <div className="flex flex-wrap items-center gap-2.5">
                  <select
                    aria-label="Filter by Person Booking"
                    value={effectiveMonthlyPlayerFilter}
                    onChange={(e) => setMonthlyPlayerFilter(e.target.value)}
                    className="px-4 py-2 text-[13px] font-semibold text-slate-800 ios-field rounded-full min-h-[44px] cursor-pointer"
                  >
                    <option value="ALL">All Persons</option>
                    {monthlyBookingPlayers.map((p) => (
                      <option key={p.playerId} value={p.playerId}>
                        {p.playerName}
                      </option>
                    ))}
                  </select>

                  <div className="flex items-center gap-0.5 p-1 ios-segmented rounded-full">
                    {(['ALL', 'Court A', 'Court B'] as const).map((c) => (
                      <button
                        key={c}
                        type="button"
                        onClick={() => setMonthlyCourtFilter(c)}
                        className={`px-3.5 py-1.5 text-[13px] font-semibold rounded-full transition-all whitespace-nowrap min-h-[36px] cursor-pointer ${
                          monthlyCourtFilter === c
                            ? 'ios-segmented-active text-slate-900'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {c === 'ALL' ? 'All Courts' : c}
                      </button>
                    ))}
                  </div>

                  <div className="flex items-center gap-0.5 p-1 ios-segmented rounded-full">
                    {(
                      [
                        { id: 'ALL', label: 'All Statuses' },
                        { id: 'active', label: 'Active' },
                        { id: 'rain_cancelled', label: 'Rain (MYR 0)' },
                      ] as const
                    ).map((st) => (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setMonthlyStatusFilter(st.id)}
                        className={`px-3.5 py-1.5 text-[13px] font-semibold rounded-full transition-all whitespace-nowrap min-h-[36px] cursor-pointer ${
                          monthlyStatusFilter === st.id
                            ? 'ios-segmented-active text-slate-900'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {st.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {filteredMonthlyBookings.length === 0 ? (
                <div className="p-10 text-center text-[15px] text-slate-500">
                  No bookings match the selected filters for {formatReadableMonth(selectedMonth)}.
                </div>
              ) : (
                <div className="overflow-x-auto">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-900/[0.06] bg-slate-900/[0.025] text-[12px] font-semibold text-slate-500">
                        <th className="py-3.5 px-4 sm:px-5">Date</th>
                        <th className="py-3.5 px-4">Day</th>
                        <th className="py-3.5 px-4">Court</th>
                        <th className="py-3.5 px-4">Time Slot</th>
                        <th className="py-3.5 px-4">Person Booking</th>
                        <th className="py-3.5 px-4">Status & Notes</th>
                        <th className="py-3.5 px-4 text-right">Fee (MYR)</th>
                        <th className="py-3.5 px-4 sm:px-5 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/[0.06] text-[14px]">
                      {filteredMonthlyBookings.map((b) => {
                        const isRain = b.status === 'rain_cancelled';
                        const isEditingFee = editingBookingId === b.id;

                        return (
                          <tr
                            key={b.id}
                            className="odd:bg-white/45 even:bg-slate-900/[0.04] hover:bg-emerald-500/[0.07] transition-colors"
                          >
                            <td className="py-2 px-4 sm:px-5 font-mono text-[14px] font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                              {formatDDMMYYYY(b.date)}
                            </td>
                            <td className="py-2 px-4 text-[14px] font-medium text-slate-600 whitespace-nowrap">
                              {getDayOfWeekName(b.date)}
                            </td>
                            <td className="py-2 px-4 text-[14px] font-semibold text-slate-900 whitespace-nowrap">
                              {b.courtId}
                            </td>
                            <td className="py-2 px-4 font-mono text-[14px] font-semibold tabular-nums text-slate-900 whitespace-nowrap">
                              {b.slotId} hrs
                            </td>
                            <td className="py-2 px-4 text-[14px] font-semibold text-slate-900">
                              {b.playerName}
                            </td>
                            <td className="py-2 px-4 text-[14px]">
                              <span
                                className={
                                  isRain
                                    ? 'font-semibold text-sky-700'
                                    : 'font-semibold text-emerald-700'
                                }
                              >
                                {isRain ? 'Cancelled on Rain (MYR 0.00)' : 'Active Booking'}
                              </span>
                              {isRain && b.notes && (
                                <>
                                  <span aria-hidden="true" className="text-slate-300">
                                    {' '}
                                    ·{' '}
                                  </span>
                                  <span className="text-slate-500">{b.notes}</span>
                                </>
                              )}
                            </td>
                            <td className="py-2 px-4 text-right font-mono text-[14px] tabular-nums whitespace-nowrap">
                              {isEditingFee ? (
                                <div className="inline-flex items-center gap-1.5 justify-end">
                                  <input
                                    type="number"
                                    min="0"
                                    step="0.50"
                                    value={editingBookingFeeInput}
                                    onChange={(e) => setEditingBookingFeeInput(e.target.value)}
                                    className="w-24 px-2.5 py-1 text-right text-[14px] font-mono ios-field rounded-[10px] min-h-[30px]"
                                  />
                                  <button
                                    type="button"
                                    onClick={() => handleSaveBookingFee(b.id)}
                                    className="px-3 py-1 text-[14px] font-semibold text-white bg-emerald-700 rounded-full ios-pressable min-h-[30px] cursor-pointer"
                                  >
                                    Save
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setEditingBookingId(null)}
                                    className="px-2 py-1 text-[14px] text-slate-500 min-h-[30px] cursor-pointer"
                                  >
                                    Cancel
                                  </button>
                                </div>
                              ) : isRain ? (
                                <div>
                                  <span className="line-through text-[14px] text-slate-400 mr-1.5">
                                    {formatMYR(b.standardFee)}
                                  </span>
                                  <span className="font-bold text-sky-900">MYR 0.00</span>
                                </div>
                              ) : (
                                <span className="font-bold text-slate-900">
                                  {formatMYR(b.fee)}
                                </span>
                              )}
                            </td>
                            <td className="py-2 px-4 sm:px-5 text-right text-[14px] whitespace-nowrap">
                              <div className="inline-flex items-center gap-2">
                                <button
                                  type="button"
                                  onClick={() => toggleRainCancellation(b.id)}
                                  className={`px-3 py-1 rounded-full text-[14px] font-semibold ios-pressable min-h-[30px] cursor-pointer ${
                                    isRain
                                      ? 'bg-slate-900/[0.06] text-slate-800 hover:bg-slate-900/[0.1]'
                                      : 'bg-sky-600/12 text-sky-900 hover:bg-sky-600/20'
                                  }`}
                                >
                                  {isRain ? 'Restore Active' : 'Rain - MYR0'}
                                </button>
                                {!isRain && !isEditingFee && (
                                  <button
                                    type="button"
                                    onClick={() => {
                                      setEditingBookingId(b.id);
                                      setEditingBookingFeeInput(String(b.fee));
                                    }}
                                    className="px-3 py-1 text-[14px] font-semibold text-slate-700 bg-slate-900/[0.055] hover:bg-slate-900/[0.1] rounded-full ios-pressable min-h-[30px] cursor-pointer"
                                  >
                                    Edit Fee
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => openDeleteBookingPasswordModal(b)}
                                  className="w-8 h-8 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 flex items-center justify-center ios-pressable cursor-pointer"
                                  title="Delete booking"
                                >
                                  <Trash2 className="w-4 h-4" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>
              )}
            </section>
          </motion.div>
        )}

        {/* =====================================================================
            TAB 3: MAINTENANCE (Schedule Court Maintenance & Track Work Orders)
           ===================================================================== */}
        {activeTab === 'maintenance' && (
          <motion.div
            key="tab-maintenance"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start"
          >
            {/* Left 5 Cols: Schedule Maintenance Form */}
            <div className="lg:col-span-5 ios-glass-panel rounded-[28px] p-5 sm:p-6 space-y-5">
              <div className="pb-4 border-b border-slate-900/[0.06]">
                <h2 className="text-[19px] sm:text-[21px] font-bold tracking-[-0.02em] text-slate-900 flex items-center gap-2">
                  <Wrench className="w-5 h-5 text-emerald-700" />
                  Schedule Court Maintenance And Event
                </h2>
                <p className="text-[13px] sm:text-[14px] text-slate-500 mt-0.5">
                  Scheduled or In-Progress tasks automatically lock the selected court slot.
                </p>
              </div>

              <form onSubmit={handleCreateMaintenance} className="space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[13px] font-semibold text-slate-600">Date</label>
                    <input
                      type="date"
                      required
                      value={maintDate}
                      onChange={(e) => setMaintDate(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-[15px] font-mono ios-field rounded-[14px] min-h-[46px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[13px] font-semibold text-slate-600">Court</label>
                    <select
                      value={maintCourt}
                      onChange={(e) => setMaintCourt(e.target.value as CourtId)}
                      className="w-full px-3.5 py-2.5 text-[15px] ios-field rounded-[14px] min-h-[46px]"
                    >
                      <option value="Court A">Court A</option>
                      <option value="Court B">Court B</option>
                    </select>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[13px] font-semibold text-slate-600">
                      Blocked Time Slot
                    </label>
                    <select
                      value={maintSlot}
                      onChange={(e) => setMaintSlot(e.target.value as MaintenanceSlotId)}
                      className="w-full px-3.5 py-2.5 text-[15px] font-mono ios-field rounded-[14px] min-h-[46px]"
                    >
                      <option value="ALL_DAY">ALL_DAY (Full Court Lock)</option>
                      {DEFAULT_SLOTS.map((s) => (
                        <option key={s.slotId} value={s.slotId}>
                          {s.slotId} hrs
                        </option>
                      ))}
                    </select>
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[13px] font-semibold text-slate-600">
                      Category
                    </label>
                    <select
                      value={maintCategory}
                      onChange={(e) =>
                        setMaintCategory(e.target.value as MaintenanceCategory)
                      }
                      className="w-full px-3.5 py-2.5 text-[15px] ios-field rounded-[14px] min-h-[46px]"
                    >
                      <option value="Surface Resurfacing">Surface Resurfacing</option>
                      <option value="Net & Posts">Net & Posts</option>
                      <option value="Floodlight System">Floodlight System</option>
                      <option value="Line Repainting">Line Repainting</option>
                      <option value="Drainage & Rain Clearing">Drainage & Rain Clearing</option>
                      <option value="General Inspection">General Inspection</option>
                      <option value="KTT Event">KTT Event</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[13px] font-semibold text-slate-600">
                    Maintenance Work Title
                  </label>
                  <input
                    type="text"
                    required
                    maxLength={100}
                    value={maintTitle}
                    onChange={(e) => setMaintTitle(e.target.value)}
                    placeholder="e.g. Floodlight Halide Replacement on Court A"
                    className="w-full px-3.5 py-2.5 text-[15px] ios-field rounded-[14px] min-h-[46px]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div className="space-y-1">
                    <label className="block text-[13px] font-semibold text-slate-600">
                      Technician / Vendor
                    </label>
                    <input
                      type="text"
                      maxLength={80}
                      value={maintTechnician}
                      onChange={(e) => setMaintTechnician(e.target.value)}
                      placeholder="CourtCare MY"
                      className="w-full px-3.5 py-2.5 text-[15px] ios-field rounded-[14px] min-h-[46px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[13px] font-semibold text-slate-600">
                      Cost (MYR)
                    </label>
                    <input
                      type="number"
                      min="0"
                      step="1"
                      value={maintCost}
                      onChange={(e) => setMaintCost(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-[15px] font-mono ios-field rounded-[14px] min-h-[46px]"
                    />
                  </div>
                  <div className="space-y-1">
                    <label className="block text-[13px] font-semibold text-slate-600">
                      Initial Status
                    </label>
                    <select
                      value={maintStatus}
                      onChange={(e) => setMaintStatus(e.target.value as MaintenanceStatus)}
                      className="w-full px-3.5 py-2.5 text-[15px] ios-field rounded-[14px] min-h-[46px]"
                    >
                      <option value="scheduled">Scheduled</option>
                      <option value="in_progress">In Progress</option>
                      <option value="completed">Completed</option>
                    </select>
                  </div>
                </div>

                <div className="space-y-1">
                  <label className="block text-[13px] font-semibold text-slate-600">
                    Maintenance Notes
                  </label>
                  <textarea
                    rows={2}
                    maxLength={300}
                    value={maintNotes}
                    onChange={(e) => setMaintNotes(e.target.value)}
                    placeholder="Scope of work or parts replaced..."
                    className="w-full px-3.5 py-2.5 text-[15px] ios-field rounded-[14px]"
                  />
                </div>

                {maintFeedback && (
                  <div
                    className={`px-4 py-3 rounded-[18px] text-[14px] font-medium border ${
                      maintFeedback.type === 'success'
                        ? 'bg-emerald-500/10 border-emerald-600/20 text-emerald-900'
                        : 'bg-rose-500/10 border-rose-500/20 text-rose-800'
                    }`}
                  >
                    {maintFeedback.message}
                  </div>
                )}

                <button
                  type="submit"
                  className="w-full py-3.5 px-5 text-[15px] font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-full ios-pressable shadow-[0_8px_22px_-4px_rgba(4,120,87,0.38)] flex items-center justify-center gap-2 min-h-[50px] cursor-pointer"
                >
                  <Plus className="w-5 h-5" />
                  Add Maintenance Log
                </button>
              </form>
            </div>

            {/* Right 7 Cols: Maintenance Log List */}
            <div className="lg:col-span-7 ios-glass-panel rounded-[28px] overflow-hidden">
              <div className="p-5 sm:p-6 border-b border-slate-900/[0.06] flex items-center justify-between gap-3">
                <div>
                  <h2 className="text-[19px] sm:text-[21px] font-bold tracking-[-0.02em] text-slate-900">
                    Court Maintenance Schedule & History
                  </h2>
                  <p className="text-[13px] sm:text-[14px] text-slate-500 mt-0.5">
                    Mark a task Completed once the court is ready to reopen for bookings.
                  </p>
                </div>
                <span className="text-[13px] font-mono font-semibold tabular-nums text-slate-500 whitespace-nowrap">
                  {maintenanceTasks.length} records
                </span>
              </div>

              {maintenanceTasks.length === 0 ? (
                <div className="p-10 text-center text-[15px] text-slate-500">
                  No maintenance tasks logged yet.
                </div>
              ) : (
                <div className="divide-y divide-slate-900/[0.06]">
                  {maintenanceTasks.map((task) => (
                    <div
                      key={task.id}
                      className="p-5 hover:bg-white/60 transition-colors space-y-2.5"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2 text-[13px] text-slate-500">
                          <span className="font-mono font-semibold text-slate-900 tabular-nums">
                            {task.date}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span className="font-semibold text-slate-900">{task.courtId}</span>
                          <span aria-hidden="true">·</span>
                          <span className="font-mono font-medium tabular-nums text-slate-700">
                            {task.slotId === 'ALL_DAY' ? 'ALL DAY' : `${task.slotId} hrs`}
                          </span>
                          <span aria-hidden="true">·</span>
                          <span>{task.category}</span>
                        </div>

                        <div className="flex items-center gap-3">
                          <span className="font-mono text-[14px] font-bold text-slate-900 tabular-nums">
                            {formatMYR(task.cost)}
                          </span>
                          <span
                            className={`text-[13px] font-semibold ${
                              task.status === 'completed'
                                ? 'text-emerald-700'
                                : task.status === 'in_progress'
                                ? 'text-amber-700'
                                : 'text-slate-600'
                            }`}
                          >
                            {task.status === 'completed'
                              ? 'Completed (Open)'
                              : task.status === 'in_progress'
                              ? 'In Progress (Blocked)'
                              : 'Scheduled (Blocked)'}
                          </span>
                        </div>
                      </div>

                      <div className="text-[17px] font-bold tracking-[-0.01em] text-slate-900">
                        {task.title}
                      </div>

                      <div className="text-[13px] text-slate-500">
                        Technician: {task.technician}
                        {task.notes ? ` · ${task.notes}` : ''}
                      </div>

                      <div className="pt-1.5 flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                          {task.status !== 'completed' && (
                            <>
                              {task.status === 'scheduled' && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    updateMaintenanceStatus(task.id, 'in_progress')
                                  }
                                  className="px-4 py-2 text-[13px] font-semibold bg-amber-500/15 text-amber-900 hover:bg-amber-500/22 rounded-full ios-pressable min-h-[40px] cursor-pointer"
                                >
                                  Start Work
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={() =>
                                  updateMaintenanceStatus(task.id, 'completed')
                                }
                                className="px-4 py-2 text-[13px] font-semibold bg-emerald-600/14 text-emerald-900 hover:bg-emerald-600/22 rounded-full ios-pressable min-h-[40px] cursor-pointer"
                              >
                                Mark Completed & Reopen
                              </button>
                            </>
                          )}
                        </div>

                        <button
                          type="button"
                          onClick={() => deleteMaintenanceTask(task.id)}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 text-[13px] font-semibold text-slate-500 hover:text-rose-600 rounded-full hover:bg-rose-500/10 ios-pressable min-h-[40px] cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          Delete
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </motion.div>
        )}

        {/* =====================================================================
            TAB 4: ADMIN & RATES (Edit Slot Rental Fees & Monthly Player Totals)
           ===================================================================== */}
        {activeTab === 'admin' && (
          <motion.div
            key="tab-admin"
            initial={{ opacity: 0, y: 6 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.18, ease: [0.16, 1, 0.3, 1] }}
            className="space-y-5 sm:space-y-7"
          >
            {adminFeedback && (
              <div className="px-4 py-3.5 ios-glass-panel rounded-[20px] border-emerald-600/25 text-emerald-900 text-[14px] font-medium">
                {adminFeedback}
              </div>
            )}

            <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 sm:gap-6 items-start">
              {/* Left 6 Cols: Edit Rental Fee for Each of the 7 Time Slots */}
              <section className="lg:col-span-6 ios-glass-panel rounded-[28px] overflow-hidden">
                <div className="p-5 sm:p-6 border-b border-slate-900/[0.06]">
                  <h2 className="text-[19px] sm:text-[21px] font-bold tracking-[-0.02em] text-slate-900 flex items-center gap-2">
                    <Sliders className="w-5 h-5 text-emerald-700" />
                    Standard Rental Fee per Slot (MYR)
                  </h2>
                  <p className="text-[13px] sm:text-[14px] text-slate-500 mt-0.5">
                    Configure standard MYR rates for each of the 7 daily windows across Court A & B.
                  </p>
                </div>

                <div className="divide-y divide-slate-900/[0.06]">
                  {DEFAULT_SLOTS.map((slot) => {
                    const currentFee = slotPriceMap.get(slot.slotId) ?? slot.fee;
                    const draftVal =
                      slotFeeDrafts[slot.slotId] !== undefined
                        ? slotFeeDrafts[slot.slotId]
                        : String(currentFee);

                    return (
                      <div
                        key={slot.slotId}
                        className="px-5 py-4 flex flex-wrap items-center justify-between gap-4 hover:bg-white/60 transition-colors"
                      >
                        <div>
                          <div className="flex items-center gap-2">
                            <span className="text-[16px] font-mono font-bold text-slate-900 tabular-nums">
                              {slot.slotId}
                            </span>
                            <span aria-hidden="true" className="text-slate-300">
                              ·
                            </span>
                            <span className="text-[13px] text-slate-500">
                              {slot.label} ({slot.hours} hrs)
                            </span>
                          </div>
                          <div className="text-[13px] text-slate-500 mt-0.5">
                            Active Rate:{' '}
                            <span className="font-mono font-semibold text-slate-900 tabular-nums">
                              {formatMYR(currentFee)}
                            </span>
                          </div>
                        </div>

                        <div className="flex items-center gap-2">
                          <span className="text-[13px] font-mono font-semibold text-slate-500">
                            MYR
                          </span>
                          <input
                            type="number"
                            min="0"
                            step="1"
                            value={draftVal}
                            onChange={(e) =>
                              setSlotFeeDrafts((prev) => ({
                                ...prev,
                                [slot.slotId]: e.target.value,
                              }))
                            }
                            className="w-24 px-3 py-2 text-[15px] font-mono font-bold text-right ios-field rounded-[14px] min-h-[42px]"
                          />
                          <button
                            type="button"
                            onClick={() => handleSaveSlotRate(slot.slotId)}
                            className="px-4 py-2 text-[13px] font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-full ios-pressable whitespace-nowrap min-h-[42px] cursor-pointer"
                          >
                            Update
                          </button>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </section>

              {/* Right 6 Cols: Monthly Total Overrides + Player Registry */}
              <div className="lg:col-span-6 space-y-5 sm:space-y-6">
                {/* Registered Players Directory */}
                <section className="ios-glass-panel rounded-[28px] overflow-hidden">
                  <div className="p-5 sm:p-6 border-b border-slate-900/[0.06] space-y-4">
                    <div>
                      <h2 className="text-[19px] sm:text-[21px] font-bold tracking-[-0.02em] text-slate-900">
                        Registered Club Users ({players.length})
                      </h2>
                      <p className="text-[13px] sm:text-[14px] text-slate-500 mt-0.5">
                        Register and manage players available in the court booking selector.
                      </p>
                    </div>

                    <form
                      onSubmit={async (e) => {
                        e.preventDefault();
                        try {
                          const created = await addPlayer(newUserName, newUserType, '');
                          setSelectedPlayerId(created.id);
                          setNewUserName('');
                          setAdminFeedback(
                            `Registered player "${created.name}" (${created.membershipType} · ${created.membershipCode}).`
                          );
                        } catch (err) {
                          setAdminFeedback(
                            err instanceof Error ? err.message : 'Failed to register player.'
                          );
                        }
                      }}
                      className="p-4 bg-slate-900/[0.032] border border-slate-900/[0.06] rounded-[22px] space-y-3.5"
                    >
                      <div className="text-[15px] font-bold text-slate-900 flex items-center gap-1.5">
                        <UserPlus className="w-4 h-4 text-emerald-700" />
                        Register New Player
                      </div>
                      <div className="grid grid-cols-[1fr_132px] sm:grid-cols-[1fr_156px] gap-3">
                        <div className="space-y-1 min-w-0">
                          <label className="block text-[13px] font-semibold text-slate-600">
                            Full Name
                          </label>
                          <input
                            type="text"
                            required
                            maxLength={80}
                            value={newUserName}
                            onChange={(e) => setNewUserName(e.target.value)}
                            placeholder="e.g. Dato' Hafiz Ibrahim"
                            className="w-full px-3.5 py-2.5 text-[15px] ios-field rounded-[14px] min-h-[46px]"
                          />
                        </div>
                        <div className="space-y-1 min-w-0">
                          <label className="block text-[13px] font-semibold text-slate-600">
                            Category
                          </label>
                          <select
                            value={newUserType}
                            onChange={(e) => setNewUserType(e.target.value as MembershipType)}
                            className="w-full px-3 py-2.5 text-[15px] ios-field rounded-[14px] min-h-[46px]"
                          >
                            <option value="Team">Team</option>
                            <option value="Coach">Coach</option>
                            <option value="Member">Member</option>
                            <option value="Guest">Guest</option>
                          </select>
                        </div>
                      </div>
                      <button
                        type="submit"
                        className="w-full py-3 px-4 text-[15px] font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-full ios-pressable shadow-[0_4px_14px_-2px_rgba(4,120,87,0.3)] min-h-[46px] cursor-pointer"
                      >
                        Register Player
                      </button>
                    </form>
                  </div>
                  <div className="divide-y divide-slate-900/[0.06] max-h-96 overflow-y-auto">
                    {players.map((p) => {
                      const isEditingPlayer = editingPlayerId === p.id;

                      if (isEditingPlayer) {
                        return (
                          <form
                            key={p.id}
                            onSubmit={(e) => handleSavePlayerEdit(e, p.id)}
                            onKeyDown={(e) => {
                              if (e.key === 'Escape') setEditingPlayerId(null);
                            }}
                            className="px-4 py-2 flex flex-wrap items-center gap-2 bg-emerald-500/[0.06]"
                          >
                            <input
                              type="text"
                              required
                              autoFocus
                              maxLength={80}
                              value={editPlayerName}
                              onChange={(e) => setEditPlayerName(e.target.value)}
                              aria-label="Edit player name"
                              className="flex-1 min-w-[140px] px-2.5 py-1 text-[14px] font-medium ios-field rounded-[10px] min-h-[34px]"
                            />
                            <select
                              value={editPlayerType}
                              onChange={(e) =>
                                setEditPlayerType(e.target.value as MembershipType)
                              }
                              aria-label="Edit player category"
                              className="px-2.5 py-1 text-[13px] font-medium ios-field rounded-[10px] min-h-[34px]"
                            >
                              <option value="Team">Team</option>
                              <option value="Coach">Coach</option>
                              <option value="Member">Member</option>
                              <option value="Guest">Guest</option>
                            </select>
                            <div className="flex items-center gap-1.5 shrink-0">
                              <button
                                type="submit"
                                disabled={isSavingPlayerEdit}
                                className="px-3 py-1 text-[12px] font-semibold text-white bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 rounded-full ios-pressable min-h-[32px] cursor-pointer"
                              >
                                {isSavingPlayerEdit ? 'Saving...' : 'Save'}
                              </button>
                              <button
                                type="button"
                                onClick={() => setEditingPlayerId(null)}
                                className="px-2.5 py-1 text-[12px] font-medium text-slate-500 hover:text-slate-900 min-h-[32px] cursor-pointer"
                              >
                                Cancel
                              </button>
                            </div>
                          </form>
                        );
                      }

                      return (
                        <div
                          key={p.id}
                          className="px-5 py-1.5 flex items-center justify-between gap-2 text-[14px] hover:bg-white/60 transition-colors"
                        >
                          <div className="flex items-center gap-2 min-w-0">
                            <span className="font-semibold text-slate-900 truncate">{p.name}</span>
                            <span aria-hidden="true" className="text-slate-300 shrink-0">
                              |
                            </span>
                            <span className="text-[13px] font-medium text-slate-500 shrink-0">
                              {p.membershipType}
                            </span>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => startEditPlayer(p)}
                              className="w-8 h-8 rounded-full text-slate-400 hover:text-emerald-700 hover:bg-emerald-500/10 flex items-center justify-center ios-pressable cursor-pointer"
                              title="Edit player"
                              aria-label={`Edit ${p.name}`}
                            >
                              <Edit3 className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() => deletePlayer(p.id)}
                              className="w-8 h-8 rounded-full text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 flex items-center justify-center ios-pressable cursor-pointer"
                              title="Delete player"
                              aria-label={`Delete ${p.name}`}
                            >
                              <Trash2 className="w-4 h-4" />
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </section>
              </div>
            </div>
          </motion.div>
        )}

        {/* TAB 5: BUDGET REPORT */}
        {activeTab === 'budget' && unlockedProtectedTabs.budget && (
          <BudgetReportTab
            bookings={bookings}
            monthlyAdjustments={monthlyAdjustments}
            maintenanceTasks={maintenanceTasks}
            budgetSettings={budgetSettings}
            budgetEntries={budgetEntries}
            saveBudgetYearSetting={saveBudgetYearSetting}
            addBudgetEntry={addBudgetEntry}
            updateBudgetEntry={updateBudgetEntry}
            deleteBudgetEntry={deleteBudgetEntry}
          />
        )}
      </main>

      {/* iOS 27 Floating Liquid Glass Tab Dock (Visible on Phone/Tablet < md) */}
      <nav
        aria-label="Mobile Navigation"
        className="md:hidden fixed bottom-[max(12px,env(safe-area-inset-bottom))] left-3 right-3 z-40 h-[62px] rounded-full ios-glass-dock px-1.5 grid grid-cols-5 items-center gap-1"
      >
        <button
          type="button"
          onClick={() => setActiveTab('booking')}
          className={`h-[50px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all ios-pressable cursor-pointer ${
            activeTab === 'booking'
              ? 'text-emerald-800 bg-emerald-600/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <Calendar className="w-[18px] h-[18px]" />
          <span>Booking</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('monthly')}
          className={`h-[50px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all ios-pressable cursor-pointer ${
            activeTab === 'monthly'
              ? 'text-emerald-800 bg-emerald-600/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          <FileText className="w-[18px] h-[18px]" />
          <span>Monthly</span>
        </button>
        <button
          type="button"
          aria-disabled={!unlockedProtectedTabs.maintenance}
          onClick={() => handleRequestProtectedTab('maintenance')}
          className={`h-[50px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all ios-pressable cursor-pointer ${
            !unlockedProtectedTabs.maintenance
              ? 'text-slate-400 opacity-75 hover:opacity-100'
              : activeTab === 'maintenance'
              ? 'text-emerald-800 bg-emerald-600/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {unlockedProtectedTabs.maintenance ? (
            <Wrench className="w-[18px] h-[18px]" />
          ) : (
            <Lock className="w-[16px] h-[16px]" />
          )}
          <span>Maint.</span>
        </button>
        <button
          type="button"
          aria-disabled={!unlockedProtectedTabs.admin}
          onClick={() => handleRequestProtectedTab('admin')}
          className={`h-[50px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all ios-pressable cursor-pointer ${
            !unlockedProtectedTabs.admin
              ? 'text-slate-400 opacity-75 hover:opacity-100'
              : activeTab === 'admin'
              ? 'text-emerald-800 bg-emerald-600/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {unlockedProtectedTabs.admin ? (
            <Sliders className="w-[18px] h-[18px]" />
          ) : (
            <Lock className="w-[16px] h-[16px]" />
          )}
          <span>Admin</span>
        </button>
        <button
          type="button"
          aria-disabled={!unlockedProtectedTabs.budget}
          onClick={() => handleRequestProtectedTab('budget')}
          className={`h-[50px] rounded-full flex flex-col items-center justify-center gap-0.5 text-[10px] font-semibold transition-all ios-pressable cursor-pointer ${
            !unlockedProtectedTabs.budget
              ? 'text-slate-400 opacity-75 hover:opacity-100'
              : activeTab === 'budget'
              ? 'text-emerald-800 bg-emerald-600/[0.12] shadow-[inset_0_1px_0_rgba(255,255,255,0.8)]'
              : 'text-slate-600 hover:text-slate-900'
          }`}
        >
          {unlockedProtectedTabs.budget ? (
            <Wallet className="w-[18px] h-[18px]" />
          ) : (
            <Lock className="w-[16px] h-[16px]" />
          )}
          <span>Budget</span>
        </button>
      </nav>

      {/* Protected Tab Password Unlock Popup Sheet (Maintenance & Admin & Rates — No Clue) */}
      <AnimatePresence>
        {pendingUnlockTab && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-slate-950/38 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="protected-tab-password-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="bg-white/92 backdrop-blur-2xl border border-white/80 rounded-t-[32px] sm:rounded-[28px] max-w-md w-full p-6 space-y-5 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.28)]"
            >
              <div className="sm:hidden flex justify-center -mt-2 mb-1">
                <div className="w-10 h-1 rounded-full bg-slate-900/15" />
              </div>

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-[14px] bg-emerald-500/10 border border-emerald-600/20 flex items-center justify-center text-emerald-800 shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3
                      id="protected-tab-password-modal-title"
                      className="text-[17px] font-bold tracking-[-0.02em] text-slate-900 font-display"
                    >
                      Password Required
                    </h3>
                    <p className="text-[13px] text-slate-500 mt-0.5 leading-snug">
                      Enter password to {pendingUnlockTab === 'budget' ? 'view' : 'enable'}{' '}
                      <span className="font-semibold text-slate-700">
                        {pendingUnlockTab === 'maintenance'
                          ? 'Maintenance'
                          : pendingUnlockTab === 'admin'
                          ? 'Admin & Rates'
                          : 'Budget Report'}
                      </span>
                      .
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPendingUnlockTab(null);
                    setTabPasswordInput('');
                    setTabPasswordError(null);
                  }}
                  className="w-9 h-9 rounded-full bg-slate-900/[0.06] hover:bg-slate-900/[0.11] text-slate-500 hover:text-slate-800 flex items-center justify-center ios-pressable shrink-0 cursor-pointer"
                  aria-label="Close password dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleVerifyProtectedTabPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="protected-tab-password-input"
                    className="block text-[13px] font-semibold text-slate-600"
                  >
                    Password
                  </label>
                  <input
                    id="protected-tab-password-input"
                    type="password"
                    autoFocus
                    required
                    value={tabPasswordInput}
                    onChange={(e) => {
                      setTabPasswordInput(e.target.value);
                      if (tabPasswordError) setTabPasswordError(null);
                    }}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 text-[15px] font-mono ios-field rounded-[14px] min-h-[46px]"
                  />
                </div>

                {tabPasswordError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-[14px] text-[13px] font-medium text-rose-800">
                    {tabPasswordError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingUnlockTab(null);
                      setTabPasswordInput('');
                      setTabPasswordError(null);
                    }}
                    className="px-4 py-2.5 text-[14px] font-semibold text-slate-600 bg-slate-900/[0.06] hover:bg-slate-900/[0.1] rounded-full ios-pressable min-h-[44px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 text-[14px] font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-full ios-pressable shadow-[0_4px_14px_-2px_rgba(4,120,87,0.35)] min-h-[44px] cursor-pointer"
                  >
                    Unlock
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Admin Password Verification Sheet (iOS 27 Liquid Glass) */}
      <AnimatePresence>
        {pendingPasswordPlayerId && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-slate-950/35 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="admin-password-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="bg-white/92 backdrop-blur-2xl border border-white/80 rounded-t-[32px] sm:rounded-[28px] max-w-md w-full p-6 pb-8 sm:pb-6 space-y-5 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.28)]"
            >
              {/* Mobile Sheet Grabber */}
              <div className="sm:hidden w-10 h-1 rounded-full bg-slate-900/15 mx-auto -mt-2 mb-1" />

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-[14px] bg-emerald-500/12 border border-emerald-600/20 flex items-center justify-center text-emerald-800 shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3
                      id="admin-password-modal-title"
                      className="text-[17px] font-bold tracking-[-0.015em] text-slate-900 font-display"
                    >
                      Admin Password Required
                    </h3>
                    <p className="text-[13px] text-slate-500 mt-0.5 leading-snug">
                      Authenticate to edit the monthly rental total for{' '}
                      <span className="font-semibold text-slate-700">
                        {monthlyPlayerSummaries.find(
                          (r) => r.playerId === pendingPasswordPlayerId
                        )?.playerName || 'this player'}
                      </span>
                      .
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setPendingPasswordPlayerId(null);
                    setAdminPasswordInput('');
                    setAdminPasswordError(null);
                  }}
                  className="w-9 h-9 rounded-full bg-slate-900/[0.06] hover:bg-slate-900/[0.11] text-slate-500 hover:text-slate-800 flex items-center justify-center ios-pressable shrink-0 cursor-pointer"
                  aria-label="Close password dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleVerifyAdminPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="admin-monthly-password-input"
                    className="block text-[13px] font-semibold text-slate-600"
                  >
                    Enter Admin Password
                  </label>
                  <input
                    id="admin-monthly-password-input"
                    type="password"
                    autoFocus
                    required
                    value={adminPasswordInput}
                    onChange={(e) => {
                      setAdminPasswordInput(e.target.value);
                      if (adminPasswordError) setAdminPasswordError(null);
                    }}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 text-[15px] font-mono ios-field rounded-[14px] min-h-[46px]"
                  />
                </div>

                {adminPasswordError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-[14px] text-[13px] font-medium text-rose-800">
                    {adminPasswordError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setPendingPasswordPlayerId(null);
                      setAdminPasswordInput('');
                      setAdminPasswordError(null);
                    }}
                    className="px-4 py-2.5 text-[14px] font-semibold text-slate-600 bg-slate-900/[0.06] hover:bg-slate-900/[0.1] rounded-full ios-pressable min-h-[44px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 text-[14px] font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-full ios-pressable shadow-[0_4px_14px_-2px_rgba(4,120,87,0.35)] min-h-[44px] cursor-pointer"
                  >
                    Unlock & Pay
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Clear Month Password Unlock Popup Sheet (iOS 27 Liquid Glass — No Clue) */}
      <AnimatePresence>
        {showClearMonthPasswordModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-slate-950/38 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="clear-month-password-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="bg-white/92 backdrop-blur-2xl border border-white/80 rounded-t-[32px] sm:rounded-[28px] max-w-md w-full p-6 space-y-5 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.28)]"
            >
              <div className="sm:hidden flex justify-center -mt-2 mb-1">
                <div className="w-10 h-1 rounded-full bg-slate-900/15" />
              </div>

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-[14px] bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-700 shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3
                      id="clear-month-password-modal-title"
                      className="text-[17px] font-bold tracking-[-0.02em] text-slate-900 font-display"
                    >
                      Password Required
                    </h3>
                    <p className="text-[13px] text-slate-500 mt-0.5 leading-snug">
                      Enter password to enable clearing bookings for{' '}
                      <span className="font-semibold text-slate-700">
                        {formatReadableMonth(activeClearTargetMonth)}
                      </span>
                      .
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setShowClearMonthPasswordModal(false);
                    setClearMonthPasswordInput('');
                    setClearMonthPasswordError(null);
                  }}
                  className="w-9 h-9 rounded-full bg-slate-900/[0.06] hover:bg-slate-900/[0.11] text-slate-500 hover:text-slate-800 flex items-center justify-center ios-pressable shrink-0 cursor-pointer"
                  aria-label="Close password dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleVerifyClearMonthPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="clear-month-password-input"
                    className="block text-[13px] font-semibold text-slate-600"
                  >
                    Password
                  </label>
                  <input
                    id="clear-month-password-input"
                    type="password"
                    autoFocus
                    required
                    value={clearMonthPasswordInput}
                    onChange={(e) => {
                      setClearMonthPasswordInput(e.target.value);
                      if (clearMonthPasswordError) setClearMonthPasswordError(null);
                    }}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 text-[15px] font-mono ios-field rounded-[14px] min-h-[46px]"
                  />
                </div>

                {clearMonthPasswordError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-[14px] text-[13px] font-medium text-rose-800">
                    {clearMonthPasswordError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setShowClearMonthPasswordModal(false);
                      setClearMonthPasswordInput('');
                      setClearMonthPasswordError(null);
                    }}
                    className="px-4 py-2.5 text-[14px] font-semibold text-slate-600 bg-slate-900/[0.06] hover:bg-slate-900/[0.1] rounded-full ios-pressable min-h-[44px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    className="px-5 py-2.5 text-[14px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-full ios-pressable shadow-[0_4px_14px_-2px_rgba(225,29,72,0.35)] min-h-[44px] cursor-pointer"
                  >
                    Unlock
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Delete Booking Password Confirmation Popup Sheet (iOS 27 Liquid Glass — No Clue) */}
      <AnimatePresence>
        {pendingDeleteBooking && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            onClick={closeDeleteBookingPasswordModal}
            className="fixed inset-0 z-50 bg-slate-950/38 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4"
            role="dialog"
            aria-modal="true"
            aria-labelledby="delete-booking-password-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              onClick={(e) => e.stopPropagation()}
              className="bg-white/92 backdrop-blur-2xl border border-white/80 rounded-t-[32px] sm:rounded-[28px] max-w-md w-full p-6 space-y-5 shadow-[0_24px_64px_-12px_rgba(15,23,42,0.28)]"
            >
              <div className="sm:hidden flex justify-center -mt-2 mb-1">
                <div className="w-10 h-1 rounded-full bg-slate-900/15" />
              </div>

              <div className="flex items-start justify-between gap-3">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-[14px] bg-rose-500/10 border border-rose-500/20 flex items-center justify-center text-rose-700 shrink-0">
                    <Lock className="w-4 h-4" />
                  </div>
                  <div>
                    <h3
                      id="delete-booking-password-modal-title"
                      className="text-[17px] font-bold tracking-[-0.02em] text-slate-900 font-display"
                    >
                      Password Required
                    </h3>
                    <p className="text-[13px] text-slate-500 mt-0.5 leading-snug">
                      Enter password to remove{' '}
                      <span className="font-semibold text-slate-700">
                        {pendingDeleteBooking.playerName}
                      </span>{' '}
                      ({pendingDeleteBooking.courtId} · {pendingDeleteBooking.slotId}).
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closeDeleteBookingPasswordModal}
                  className="w-9 h-9 rounded-full bg-slate-900/[0.06] hover:bg-slate-900/[0.11] text-slate-500 hover:text-slate-800 flex items-center justify-center ios-pressable shrink-0 cursor-pointer"
                  aria-label="Close password dialog"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <form onSubmit={handleVerifyDeleteBookingPassword} className="space-y-4">
                <div className="space-y-1.5">
                  <label
                    htmlFor="delete-booking-password-input"
                    className="block text-[13px] font-semibold text-slate-600"
                  >
                    Password
                  </label>
                  <input
                    id="delete-booking-password-input"
                    type="password"
                    autoFocus
                    required
                    value={deleteBookingPasswordInput}
                    onChange={(e) => {
                      setDeleteBookingPasswordInput(e.target.value);
                      if (deleteBookingPasswordError) setDeleteBookingPasswordError(null);
                    }}
                    placeholder="••••••••"
                    className="w-full px-3.5 py-2.5 text-[15px] font-mono ios-field rounded-[14px] min-h-[46px]"
                  />
                </div>

                {deleteBookingPasswordError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-[14px] text-[13px] font-medium text-rose-800">
                    {deleteBookingPasswordError}
                  </div>
                )}

                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    disabled={isDeletingBooking}
                    onClick={closeDeleteBookingPasswordModal}
                    className="px-4 py-2.5 text-[14px] font-semibold text-slate-600 bg-slate-900/[0.06] hover:bg-slate-900/[0.1] rounded-full ios-pressable min-h-[44px] cursor-pointer disabled:opacity-60"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={isDeletingBooking}
                    className="px-5 py-2.5 text-[14px] font-semibold text-white bg-rose-600 hover:bg-rose-700 rounded-full ios-pressable shadow-[0_4px_14px_-2px_rgba(225,29,72,0.35)] min-h-[44px] cursor-pointer disabled:opacity-60"
                  >
                    {isDeletingBooking ? 'Removing...' : 'Confirm Remove'}
                  </button>
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Official Monthly Rental Payment Receipt Popup Sheet (iOS 27 Liquid Glass) */}
      <AnimatePresence>
        {receiptPlayerSummary && (
          <motion.div
            id="printable-receipt-modal"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-slate-950/40 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="receipt-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.98 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.98 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="bg-white border border-white/80 rounded-t-[32px] sm:rounded-[28px] max-w-2xl w-full overflow-hidden shadow-[0_28px_72px_-12px_rgba(15,23,42,0.3)] sm:my-8 max-h-[92vh] sm:max-h-none flex flex-col"
            >
              {/* Top Modal Action Bar (Hidden when printing) */}
              <div className="no-print px-5 sm:px-6 py-3.5 bg-slate-50/90 backdrop-blur-xl border-b border-slate-900/[0.06] flex flex-wrap items-center justify-between gap-3 shrink-0">
                <div className="flex items-center gap-2 text-[14px] font-semibold text-slate-800">
                  <FileText className="w-4 h-4 text-emerald-700" />
                  <span>Official Payment Receipt</span>
                </div>
                <div className="flex items-center gap-2">
                  <button
                    type="button"
                    disabled={isDownloadingReceipt}
                    onClick={() => handleDownloadReceipt(receiptPlayerSummary)}
                    className="inline-flex items-center gap-1.5 px-4 py-2 text-[13px] font-semibold text-white bg-emerald-700 hover:bg-emerald-600 disabled:opacity-60 rounded-full ios-pressable shadow-[0_3px_10px_-2px_rgba(4,120,87,0.32)] min-h-[38px] cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    {isDownloadingReceipt ? 'Generating...' : 'Download Receipt'}
                  </button>
                  <button
                    type="button"
                    onClick={() => setReceiptPlayerId(null)}
                    className="w-9 h-9 rounded-full bg-slate-900/[0.06] hover:bg-slate-900/[0.11] text-slate-500 hover:text-slate-800 flex items-center justify-center ios-pressable cursor-pointer"
                    aria-label="Close receipt modal"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Printable Receipt Content (Summaries Only) */}
              <div className="p-6 sm:p-8 space-y-6 bg-white overflow-y-auto">
                {/* Club Header & Official PAID Badge */}
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-900/[0.08]">
                  <div className="flex items-center gap-3.5">
                    <img
                      src={`${import.meta.env.BASE_URL}assets/aistudio/WhatsApp_Image_2026-11-02_at_06.31.58_20dd0823.jpeg`}
                      alt="Kelab Tenis Taiping Logo"
                      referrerPolicy="no-referrer"
                      className="w-14 h-14 rounded-[14px] object-cover ring-1 ring-slate-900/10 shadow-sm shrink-0"
                    />
                    <div>
                      <h3
                        id="receipt-modal-title"
                        className="text-xl font-bold tracking-[-0.02em] text-emerald-950 font-display"
                      >
                        KELAB TENIS TAIPING
                      </h3>
                      <p className="text-[12px] font-medium text-slate-600 mt-0.5">
                        Reg. Number : C-PRK-05188
                      </p>
                      <p className="text-[12px] font-semibold tracking-wider text-slate-500 uppercase mt-0.5">
                        OFFICIAL COURT RENTAL RECEIPT
                      </p>
                    </div>
                  </div>

                  <div className="px-4 py-1.5 bg-emerald-500/10 border-2 border-emerald-700 rounded-[14px] text-center">
                    <div className="text-sm font-bold font-mono tracking-widest text-emerald-900">
                      PAID
                    </div>
                    <div className="text-[10px] font-semibold text-emerald-800">
                      Payment Verified
                    </div>
                  </div>
                </div>

                {/* Player & Receipt Metadata */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-[13px] bg-slate-900/[0.03] p-4 rounded-[18px] border border-slate-900/[0.06]">
                  <div className="space-y-2">
                    <div>
                      <span className="text-slate-500 block text-[12px]">Received From</span>
                      <span className="text-[15px] font-bold text-slate-900">
                        {receiptPlayerSummary.playerName}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[12px]">Membership</span>
                      <span className="font-semibold text-slate-800">
                        {receiptPlayerSummary.membershipType}
                      </span>
                    </div>
                  </div>

                  <div className="space-y-2 sm:text-right">
                    <div>
                      <span className="text-slate-500 block text-[12px]">Receipt Number</span>
                      <span className="font-mono font-bold text-slate-900">
                        {getReceiptNumber(receiptPlayerSummary)}
                      </span>
                    </div>
                    <div>
                      <span className="text-slate-500 block text-[12px]">Issue Date</span>
                      <span className="font-semibold text-slate-800">
                        {formatReadableDate(getTodayStr())}
                      </span>
                    </div>
                  </div>
                </div>

                {/* Monthly Rental Summary Table (No Detailed Slot List) */}
                <div className="border border-slate-900/[0.08] rounded-[18px] overflow-hidden">
                  <table className="w-full text-left border-collapse text-[13px]">
                    <thead>
                      <tr className="bg-slate-900/[0.03] border-b border-slate-900/[0.06] text-slate-500 font-semibold">
                        <th className="py-3 px-4">Monthly Rental Summary Description</th>
                        <th className="py-3 px-4 text-right">Summary / Amount</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-900/[0.06] text-[14px]">
                      <tr>
                        <td className="py-3 px-4 text-slate-700">Billing Month</td>
                        <td className="py-3 px-4 text-right font-semibold text-slate-900">
                          {formatReadableMonth(selectedMonth)}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 text-slate-700">Active Court Slots Booked</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {receiptPlayerSummary.activeSlots} slot{receiptPlayerSummary.activeSlots === 1 ? '' : 's'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 text-slate-700">
                          Rain Cancelled Slots (Waived at MYR 0.00)
                        </td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-sky-800">
                          {receiptPlayerSummary.rainCancelledSlots} slot{receiptPlayerSummary.rainCancelledSlots === 1 ? '' : 's'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 text-slate-700">Total Monthly Slots Reserved</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-900">
                          {receiptPlayerSummary.totalSlots} slot{receiptPlayerSummary.totalSlots === 1 ? '' : 's'}
                        </td>
                      </tr>
                      <tr>
                        <td className="py-3 px-4 text-slate-700">Calculated Court Rental Fee</td>
                        <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-slate-800">
                          {formatMYR(receiptPlayerSummary.calculatedTotal)}
                        </td>
                      </tr>
                      {receiptPlayerSummary.overrideTotal >= 0 && (
                        <tr className="bg-amber-500/[0.08]">
                          <td className="py-3 px-4 font-semibold text-amber-900">
                            Admin Adjusted Monthly Total
                          </td>
                          <td className="py-3 px-4 text-right font-mono font-semibold tabular-nums text-amber-900">
                            {formatMYR(receiptPlayerSummary.overrideTotal)}
                          </td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>

                {/* Total Paid & Remarks */}
                <div className="p-4 sm:p-5 bg-emerald-500/[0.06] border border-emerald-600/20 rounded-[18px] flex flex-wrap items-center justify-between gap-4">
                  <div className="space-y-1 text-[13px] text-slate-600">
                    <div className="font-bold text-emerald-900">
                      Payment Status: PAID IN FULL
                    </div>
                    {receiptPlayerSummary.adminNote && (
                      <div className="text-slate-700 italic">
                        Note: {receiptPlayerSummary.adminNote}
                      </div>
                    )}
                  </div>

                  <div className="text-right">
                    <div className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">
                      Total Amount Paid
                    </div>
                    <div className="text-2xl font-bold font-mono tabular-nums text-emerald-950">
                      {formatMYR(receiptPlayerSummary.finalPayableTotal)}
                    </div>
                  </div>
                </div>

                <div className="pt-3 border-t border-slate-900/[0.08] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500">
                  <span>Thank you for your payment — KELAB TENIS TAIPING Management</span>
                  <span>Computer-generated official receipt</span>
                </div>
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quick Booking (Monthly Repeating) Popup Sheet (iOS 27 Liquid Glass) */}
      <AnimatePresence>
        {showQuickBookingModal && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="fixed inset-0 z-50 bg-slate-950/38 backdrop-blur-md flex items-end sm:items-center justify-center sm:p-4 overflow-y-auto"
            role="dialog"
            aria-modal="true"
            aria-labelledby="quick-booking-modal-title"
          >
            <motion.div
              initial={{ opacity: 0, y: 28, scale: 0.97 }}
              animate={{ opacity: 1, y: 0, scale: 1 }}
              exit={{ opacity: 0, y: 20, scale: 0.97 }}
              transition={{ type: 'spring', stiffness: 420, damping: 34 }}
              className="bg-white/94 backdrop-blur-2xl border border-white/80 rounded-t-[32px] sm:rounded-[28px] max-w-xl w-full overflow-hidden shadow-[0_28px_72px_-12px_rgba(15,23,42,0.3)] max-h-[92vh] flex flex-col"
            >
              {/* Mobile Sheet Grabber */}
              <div className="sm:hidden pt-2.5 flex justify-center shrink-0">
                <div className="w-10 h-1 rounded-full bg-slate-900/15" />
              </div>

              {/* Modal Header */}
              <div className="px-6 py-4 border-b border-slate-900/[0.06] flex items-start justify-between gap-3 shrink-0">
                <div className="flex items-center gap-3">
                  <div className="w-10 h-10 rounded-[14px] bg-emerald-500/12 border border-emerald-600/20 flex items-center justify-center text-emerald-800 shrink-0">
                    <Repeat className="w-4 h-4" />
                  </div>
                  <div>
                    <h3
                      id="quick-booking-modal-title"
                      className="text-[18px] font-bold tracking-[-0.02em] text-slate-900 font-display"
                    >
                      Quick Booking
                    </h3>
                    <p className="text-[13px] text-slate-500">
                      Book repeating days across a full month in one step.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={() => setShowQuickBookingModal(false)}
                  className="w-9 h-9 rounded-full bg-slate-900/[0.06] hover:bg-slate-900/[0.11] text-slate-500 hover:text-slate-800 flex items-center justify-center ios-pressable shrink-0 cursor-pointer"
                  aria-label="Close quick booking modal"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <form
                onSubmit={handleConfirmQuickBooking}
                className="p-6 space-y-5 overflow-y-auto"
              >
                {/* 1. Player & Month */}
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-[13px] font-semibold text-slate-600">
                      Player
                    </label>
                    <select
                      value={quickBookingEffectivePlayerId}
                      onChange={(e) => setQuickBookingPlayerId(e.target.value)}
                      className="w-full px-3.5 py-2.5 text-[15px] font-medium ios-field rounded-[14px] min-h-[46px]"
                    >
                      {players.map((p) => (
                        <option key={p.id} value={p.id}>
                          {p.name} ({p.membershipType})
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center justify-between gap-2">
                      <label className="block text-[13px] font-semibold text-slate-600">
                        Month ({formatReadableMonth(quickBookingMonth || getCurrentMonthStr())})
                      </label>
                      {quickBookingMonth !== getCurrentMonthStr() && (
                        <button
                          type="button"
                          onClick={() => setQuickBookingMonth(getCurrentMonthStr())}
                          className="text-[12px] font-semibold text-emerald-700 hover:text-emerald-900 cursor-pointer"
                        >
                          Current Month
                        </button>
                      )}
                    </div>
                    <input
                      type="month"
                      required
                      value={quickBookingMonth || getCurrentMonthStr()}
                      onChange={(e) => {
                        setQuickBookingMonth(e.target.value || getCurrentMonthStr());
                      }}
                      className="w-full px-3.5 py-2.5 text-[15px] font-mono font-semibold ios-field rounded-[14px] min-h-[46px]"
                    />
                  </div>
                </div>

                {/* 2. Select Days (Monday to Sunday) */}
                <div className="space-y-2">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <label className="text-[13px] font-semibold text-slate-600">
                      Select Repeating Days (Mon – Sun)
                    </label>
                    <div className="flex items-center gap-1.5 text-[12px] font-semibold">
                      <button
                        type="button"
                        onClick={() => {
                          setQuickBookingError(null);
                          setQuickBookingDays([1, 2, 3, 4, 5]);
                        }}
                        className="px-2.5 py-1 rounded-full bg-slate-900/[0.055] hover:bg-emerald-600/15 hover:text-emerald-900 text-slate-700 ios-pressable cursor-pointer"
                      >
                        Mon–Fri
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickBookingError(null);
                          setQuickBookingDays([6, 0]);
                        }}
                        className="px-2.5 py-1 rounded-full bg-slate-900/[0.055] hover:bg-emerald-600/15 hover:text-emerald-900 text-slate-700 ios-pressable cursor-pointer"
                      >
                        Sat & Sun
                      </button>
                      <button
                        type="button"
                        onClick={() => {
                          setQuickBookingError(null);
                          setQuickBookingDays([1, 2, 3, 4, 5, 6, 0]);
                        }}
                        className="px-2.5 py-1 rounded-full bg-slate-900/[0.055] hover:bg-emerald-600/15 hover:text-emerald-900 text-slate-700 ios-pressable cursor-pointer"
                      >
                        All
                      </button>
                      {quickBookingDays.length > 0 && (
                        <button
                          type="button"
                          onClick={() => setQuickBookingDays([])}
                          className="px-2 py-1 text-slate-500 hover:text-slate-900 cursor-pointer"
                        >
                          Clear
                        </button>
                      )}
                    </div>
                  </div>

                  <div className="grid grid-cols-7 gap-1.5">
                    {WEEKDAY_OPTIONS.map((wd) => {
                      const checked = quickBookingDays.includes(wd.day);
                      return (
                        <button
                          key={wd.day}
                          type="button"
                          onClick={() => toggleQuickBookingDay(wd.day)}
                          aria-pressed={checked}
                          className={`py-2.5 px-1 rounded-[16px] border flex flex-col items-center justify-center gap-1 transition-all ios-pressable cursor-pointer min-h-[60px] ${
                            checked
                              ? 'bg-emerald-700 border-emerald-700 text-white shadow-[0_6px_14px_-4px_rgba(4,120,87,0.45)]'
                              : 'bg-white/85 border-slate-900/[0.08] text-slate-700 hover:bg-white hover:border-slate-900/[0.16]'
                          }`}
                        >
                          <span className="text-[12px] font-bold">{wd.short}</span>
                          <span
                            className={`w-4 h-4 rounded-full flex items-center justify-center border ${
                              checked
                                ? 'bg-white/20 border-white/60 text-white'
                                : 'border-slate-300 bg-slate-50'
                            }`}
                          >
                            {checked && <Check className="w-2.5 h-2.5 stroke-[3]" />}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                  <div className="text-[12px] text-slate-500">
                    {quickBookingDates.length > 0
                      ? `${quickBookingDates.length} matching day${quickBookingDates.length === 1 ? '' : 's'} in ${formatReadableMonth(quickBookingMonth)}`
                      : 'Tick one or more days above to select all matching dates in the month.'}
                  </div>
                </div>

                {/* 3. Select Court (A, B, or Both) */}
                <div className="space-y-2">
                  <label className="block text-[13px] font-semibold text-slate-600">
                    Select Court
                  </label>
                  <div className="grid grid-cols-3 gap-1 p-1 ios-segmented rounded-full">
                    {(
                      [
                        { id: 'Court A', label: 'Court A' },
                        { id: 'Court B', label: 'Court B' },
                        { id: 'BOTH', label: 'Court A & B' },
                      ] as const
                    ).map((opt) => (
                      <button
                        key={opt.id}
                        type="button"
                        onClick={() => {
                          setQuickBookingError(null);
                          setQuickBookingCourtMode(opt.id);
                        }}
                        className={`py-2 px-3 text-[13px] font-semibold rounded-full transition-all min-h-[40px] cursor-pointer ${
                          quickBookingCourtMode === opt.id
                            ? 'ios-segmented-active text-slate-900'
                            : 'text-slate-500 hover:text-slate-900'
                        }`}
                      >
                        {opt.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* 4. Select Time Slot(s) */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <label className="text-[13px] font-semibold text-slate-600">
                      Select Time Slot(s)
                    </label>
                    {quickBookingSlots.length > 0 && (
                      <span className="text-[12px] font-mono font-semibold text-emerald-700">
                        {quickBookingSlots.length} selected
                      </span>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {DEFAULT_SLOTS.map((slot) => {
                      const isPicked = quickBookingSlots.includes(slot.slotId);
                      const fee = slotPriceMap.get(slot.slotId) ?? slot.fee;
                      return (
                        <button
                          key={slot.slotId}
                          type="button"
                          onClick={() => toggleQuickBookingSlot(slot.slotId)}
                          aria-pressed={isPicked}
                          className={`px-3.5 py-2.5 rounded-[16px] border flex items-center justify-between gap-2 transition-all ios-pressable cursor-pointer min-h-[48px] ${
                            isPicked
                              ? 'border-emerald-600/75 bg-emerald-500/[0.1] ring-2 ring-emerald-600/15'
                              : 'border-slate-900/[0.08] bg-white/85 hover:bg-white hover:border-slate-900/[0.16]'
                          }`}
                        >
                          <div className="flex items-center gap-2.5">
                            <span
                              className={`w-5 h-5 rounded-full flex items-center justify-center border-2 shrink-0 ${
                                isPicked
                                  ? 'bg-emerald-700 border-emerald-700 text-white'
                                  : 'border-slate-300 bg-white'
                              }`}
                            >
                              {isPicked && <Check className="w-3 h-3 stroke-[3]" />}
                            </span>
                            <span className="font-mono text-[14px] font-bold text-slate-900 tabular-nums">
                              {slot.slotId}
                            </span>
                          </div>
                          <span className="font-mono text-[13px] font-semibold text-slate-600 tabular-nums">
                            {formatMYR(fee)}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>

                {/* Live Summary Preview */}
                <div className="p-4 rounded-[20px] bg-slate-900/[0.032] border border-slate-900/[0.06] space-y-2">
                  <div className="flex items-center justify-between gap-3">
                    <div>
                      <div className="text-[13px] font-semibold text-slate-700">
                        Summary Preview
                      </div>
                      <div className="text-[12px] text-slate-500">
                        {quickBookingDates.length} day{quickBookingDates.length === 1 ? '' : 's'} ·{' '}
                        {quickBookingCourtMode === 'BOTH'
                          ? 'Court A & Court B'
                          : quickBookingCourtMode}{' '}
                        · {quickBookingSlots.length} slot
                        {quickBookingSlots.length === 1 ? '' : 's'}
                      </div>
                    </div>
                    <div className="text-right font-mono tabular-nums">
                      <div className="text-[18px] font-bold text-emerald-900">
                        {formatMYR(quickBookingPreview.totalFee)}
                      </div>
                      <div className="text-[12px] font-semibold text-slate-600">
                        {quickBookingPreview.availableCount} slot
                        {quickBookingPreview.availableCount === 1 ? '' : 's'} to book
                      </div>
                    </div>
                  </div>

                  {quickBookingPreview.skippedCount > 0 && (
                    <div className="pt-2 border-t border-slate-900/[0.06] text-[12px] font-medium text-amber-800">
                      {quickBookingPreview.skippedCount} matching slot
                      {quickBookingPreview.skippedCount === 1 ? ' is' : 's are'} already booked or
                      locked for maintenance and will be skipped automatically.
                    </div>
                  )}
                </div>

                {quickBookingError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-[14px] text-[13px] font-medium text-rose-800">
                    {quickBookingError}
                  </div>
                )}

                {/* Modal Actions */}
                <div className="flex items-center justify-end gap-2.5 pt-1">
                  <button
                    type="button"
                    onClick={() => setShowQuickBookingModal(false)}
                    className="px-4 py-2.5 text-[14px] font-semibold text-slate-600 bg-slate-900/[0.06] hover:bg-slate-900/[0.1] rounded-full ios-pressable min-h-[44px] cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="submit"
                    disabled={
                      isSubmittingQuickBooking || quickBookingPreview.availableCount === 0
                    }
                    className={`px-5 py-2.5 text-[14px] font-semibold rounded-full ios-pressable min-h-[44px] flex items-center gap-2 ${
                      quickBookingPreview.availableCount > 0 && !isSubmittingQuickBooking
                        ? 'text-white bg-emerald-700 hover:bg-emerald-600 shadow-[0_4px_14px_-2px_rgba(4,120,87,0.35)] cursor-pointer'
                        : 'text-slate-400 bg-slate-900/[0.07] cursor-not-allowed'
                    }`}
                  >
                    <Check className="w-4 h-4" />
                    <span>
                      {isSubmittingQuickBooking
                        ? 'Booking...'
                        : `Confirm ${quickBookingPreview.availableCount} Slot${
                            quickBookingPreview.availableCount === 1 ? '' : 's'
                          }`}
                    </span>
                  </button>
                </div>

                {/* 5. Optional Booking Notes */}
                <div className="space-y-1.5">
                  <label className="block text-[13px] font-semibold text-slate-600">
                    Booking Notes (Optional)
                  </label>
                  <input
                    type="text"
                    maxLength={200}
                    value={quickBookingNotes}
                    onChange={(e) => setQuickBookingNotes(e.target.value)}
                    placeholder="e.g. Monthly coaching schedule, club team training"
                    className="w-full px-3.5 py-2.5 text-[14px] ios-field rounded-[14px] min-h-[44px]"
                  />
                </div>
              </form>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Proof of Payment Slip Upload & Viewer Modal */}
      <AnimatePresence>
        {slipModalPlayer && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            transition={{ duration: 0.18 }}
            className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6 bg-slate-900/45 backdrop-blur-md overflow-y-auto"
            onClick={closePaymentSlipModal}
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.96, y: 12 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.96, y: 12 }}
              transition={{ type: 'spring', stiffness: 420, damping: 32 }}
              onClick={(e) => e.stopPropagation()}
              className="w-full max-w-lg my-auto bg-white/92 backdrop-blur-2xl rounded-[32px] border border-white/80 shadow-[0_28px_72px_-16px_rgba(15,23,42,0.34)] overflow-hidden"
            >
              {/* Modal Header */}
              <div className="px-6 py-5 border-b border-slate-900/[0.07] flex items-start justify-between gap-4">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-[14px] bg-sky-500/14 text-sky-700 flex items-center justify-center shrink-0 mt-0.5">
                    {slipModalSlips.length > 0 && activeSlipId ? (
                      <ImageIcon className="w-5 h-5" />
                    ) : (
                      <Upload className="w-5 h-5" />
                    )}
                  </div>
                  <div>
                    <h3 className="text-[19px] font-bold tracking-[-0.02em] text-slate-900">
                      Proof of Payment Slip
                    </h3>
                    <p className="text-[13px] text-slate-500 mt-0.5">
                      {slipModalPlayer.playerName} · {formatReadableMonth(selectedMonth)} ·{' '}
                      <span className="font-mono font-semibold text-slate-700">
                        {formatMYR(slipModalPlayer.finalPayableTotal)}
                      </span>
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  onClick={closePaymentSlipModal}
                  aria-label="Close payment slip modal"
                  className="w-9 h-9 rounded-full bg-slate-900/[0.06] hover:bg-slate-900/[0.12] flex items-center justify-center text-slate-600 ios-pressable cursor-pointer shrink-0"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Modal Body */}
              <div className="p-6 space-y-4 max-h-[80vh] overflow-y-auto">
                {/* Multi-Slip Selector Tabs (shown when multiple slips exist or Guest player has existing slips) */}
                {(slipModalSlips.length > 1 ||
                  (slipModalPlayer.membershipType === 'Guest' && slipModalSlips.length > 0)) && (
                  <div className="flex flex-wrap items-center gap-1.5">
                    {slipModalSlips.map((slip, index) => {
                      const isActive = activeSlipId === slip.id;
                      return (
                        <button
                          key={slip.id}
                          type="button"
                          onClick={() => handleSelectExistingSlipTab(slip.id)}
                          className={`px-3 py-1.5 text-[12px] font-semibold rounded-full ios-pressable cursor-pointer ${
                            isActive
                              ? 'bg-sky-700 text-white shadow-xs'
                              : 'bg-slate-900/[0.06] text-slate-700 hover:bg-slate-900/[0.11]'
                          }`}
                        >
                          Slip {index + 1}
                        </button>
                      );
                    })}
                    {slipModalPlayer.membershipType === 'Guest' && (
                      <button
                        type="button"
                        onClick={handleStartAddAnotherSlip}
                        className={`inline-flex items-center gap-1 px-3 py-1.5 text-[12px] font-semibold rounded-full ios-pressable cursor-pointer ${
                          activeSlipId === null
                            ? 'bg-emerald-700 text-white shadow-xs'
                            : 'bg-sky-500/14 text-sky-800 hover:bg-sky-500/22 ring-1 ring-sky-600/20'
                        }`}
                      >
                        <Plus className="w-3.5 h-3.5 stroke-[2.5]" />
                        <span>Add Slip</span>
                      </button>
                    )}
                  </div>
                )}

                {/* Pending new image preview before upload */}
                {pendingSlipUpload ? (
                  <div className="space-y-3.5">
                    <div className="rounded-[20px] overflow-hidden border border-sky-600/25 bg-slate-900/[0.03] p-2">
                      <img
                        src={pendingSlipUpload.imageDataUrl}
                        alt={`Payment slip preview for ${slipModalPlayer.playerName}`}
                        className="w-full max-h-[380px] object-contain rounded-[14px]"
                      />
                    </div>
                    <div className="flex items-center justify-between gap-3 text-[12px] text-slate-500 px-1">
                      <span className="truncate font-medium text-slate-700">
                        {pendingSlipUpload.fileName}
                      </span>
                      <span className="shrink-0 font-semibold text-sky-700">
                        Ready to upload
                      </span>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                      <label className="px-4 py-2 text-[13px] font-semibold text-slate-700 bg-slate-900/[0.06] hover:bg-slate-900/[0.1] rounded-full ios-pressable min-h-[40px] inline-flex items-center gap-1.5 cursor-pointer">
                        <Upload className="w-3.5 h-3.5" />
                        <span>Choose Another</span>
                        <input
                          type="file"
                          accept="image/*"
                          className="sr-only"
                          onChange={(e) => {
                            const f = e.target.files?.[0] || null;
                            e.target.value = '';
                            void handleSelectSlipFile(f);
                          }}
                        />
                      </label>
                      <button
                        type="button"
                        onClick={() => setPendingSlipUpload(null)}
                        className="px-4 py-2 text-[13px] font-semibold text-slate-500 hover:text-slate-900 min-h-[40px] cursor-pointer"
                      >
                        Cancel
                      </button>
                      <button
                        type="button"
                        disabled={isUploadingSlip}
                        onClick={handleConfirmSlipUpload}
                        className="px-5 py-2 text-[13px] font-semibold text-white bg-emerald-700 hover:bg-emerald-600 rounded-full ios-pressable min-h-[40px] inline-flex items-center gap-1.5 shadow-[0_4px_14px_-2px_rgba(4,120,87,0.35)] cursor-pointer disabled:opacity-60"
                      >
                        <Check className="w-4 h-4" />
                        <span>{isUploadingSlip ? 'Uploading...' : 'Upload Payment Slip'}</span>
                      </button>
                    </div>
                  </div>
                ) : isLoadingSlipFile ? (
                  <div className="py-12 text-center space-y-2">
                    <div className="w-8 h-8 mx-auto rounded-full border-2 border-sky-600/30 border-t-sky-600 animate-spin" />
                    <p className="text-[13px] font-medium text-slate-500">
                      Loading payment slip image...
                    </p>
                  </div>
                ) : loadedSlipFile && activeSlipId ? (
                  <div className="space-y-3.5">
                    <div className="rounded-[20px] overflow-hidden border border-slate-900/[0.08] bg-slate-900/[0.03] p-2">
                      <img
                        src={loadedSlipFile.imageDataUrl}
                        alt={`Uploaded payment slip for ${slipModalPlayer.playerName}`}
                        className="w-full max-h-[400px] object-contain rounded-[14px]"
                      />
                    </div>
                    <div className="flex flex-wrap items-center justify-between gap-2 text-[12px] text-slate-500 px-1">
                      <span className="truncate font-medium text-slate-700">
                        {loadedSlipFile.fileName}
                      </span>
                      <span className="font-semibold text-emerald-700">
                        Proof of payment attached
                      </span>
                    </div>

                    {confirmDeleteSlip ? (
                      <div className="p-3.5 rounded-[16px] bg-rose-500/10 border border-rose-500/25 flex flex-wrap items-center justify-between gap-3">
                        <span className="text-[13px] font-medium text-rose-800">
                          Remove this payment slip image?
                        </span>
                        <div className="flex items-center gap-2">
                          <button
                            type="button"
                            onClick={() => setConfirmDeleteSlip(false)}
                            className="px-3 py-1.5 text-[12px] font-semibold text-slate-700 bg-white/80 rounded-full hover:bg-white cursor-pointer"
                          >
                            Keep
                          </button>
                          <button
                            type="button"
                            disabled={isDeletingSlip}
                            onClick={handleDeletePaymentSlip}
                            className="px-3.5 py-1.5 text-[12px] font-semibold text-white bg-rose-600 hover:bg-rose-500 rounded-full ios-pressable cursor-pointer disabled:opacity-60"
                          >
                            {isDeletingSlip ? 'Removing...' : 'Confirm Remove'}
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteSlip(true)}
                          className="px-3.5 py-2 text-[13px] font-semibold text-rose-700 bg-rose-500/10 hover:bg-rose-500/18 rounded-full ios-pressable min-h-[40px] inline-flex items-center gap-1.5 cursor-pointer"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                          <span>Remove</span>
                        </button>
                        <div className="flex flex-wrap items-center gap-2">
                          <button
                            type="button"
                            onClick={handleDownloadSlipImage}
                            className="px-4 py-2 text-[13px] font-semibold text-slate-700 bg-slate-900/[0.06] hover:bg-slate-900/[0.1] rounded-full ios-pressable min-h-[40px] inline-flex items-center gap-1.5 cursor-pointer"
                          >
                            <Download className="w-3.5 h-3.5" />
                            <span>Download</span>
                          </button>
                          <label className="px-4 py-2 text-[13px] font-semibold text-white bg-sky-700 hover:bg-sky-600 rounded-full ios-pressable min-h-[40px] inline-flex items-center gap-1.5 cursor-pointer shadow-[0_4px_14px_-2px_rgba(3,105,161,0.3)]">
                            <Upload className="w-3.5 h-3.5" />
                            <span>Replace Slip</span>
                            <input
                              type="file"
                              accept="image/*"
                              className="sr-only"
                              onChange={(e) => {
                                const f = e.target.files?.[0] || null;
                                e.target.value = '';
                                void handleSelectSlipFile(f, 'replace');
                              }}
                            />
                          </label>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <label
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={(e) => {
                      e.preventDefault();
                      const droppedFile = e.dataTransfer.files?.[0] || null;
                      void handleSelectSlipFile(droppedFile, 'add');
                    }}
                    className="block rounded-[22px] border-2 border-dashed border-sky-600/30 bg-sky-500/[0.05] hover:bg-sky-500/[0.09] hover:border-sky-600/50 transition-colors p-8 text-center cursor-pointer"
                  >
                    <input
                      type="file"
                      accept="image/*"
                      className="sr-only"
                      disabled={isCompressingSlip}
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        e.target.value = '';
                        void handleSelectSlipFile(f, 'add');
                      }}
                    />
                    <div className="w-12 h-12 mx-auto rounded-2xl bg-sky-500/15 text-sky-700 flex items-center justify-center mb-3">
                      <Upload className="w-6 h-6" />
                    </div>
                    <p className="text-[15px] font-bold text-slate-900">
                      {isCompressingSlip
                        ? 'Preparing payment slip image...'
                        : slipModalSlips.length > 0
                        ? `Tap or drop payment slip #${slipModalSlips.length + 1} here`
                        : 'Tap or drop payment slip image here'}
                    </p>
                    <p className="text-[13px] text-slate-500 mt-1">
                      Upload bank transfer receipt or DuitNow QR screenshot (JPG, PNG, WEBP)
                    </p>
                  </label>
                )}

                {slipModalError && (
                  <div className="p-3 bg-rose-500/10 border border-rose-500/25 rounded-[14px] text-[13px] font-medium text-rose-800">
                    {slipModalError}
                  </div>
                )}

                {slipModalSuccess && (
                  <div className="p-3 bg-emerald-500/12 border border-emerald-600/25 rounded-[14px] text-[13px] font-medium text-emerald-800">
                    {slipModalSuccess}
                  </div>
                )}
              </div>
            </motion.div>
          </motion.div>
        )}
      </AnimatePresence>

      {/* Quiet Glass Footer */}
      <footer className="mt-auto border-t border-white/40 bg-white/84 backdrop-blur-xl px-6 py-4">
        <div className="max-w-[1360px] mx-auto flex flex-wrap items-center justify-between gap-4 text-[12px] text-slate-700">
          <div className="flex items-center gap-2.5">
            <img
              src={`${import.meta.env.BASE_URL}assets/aistudio/WhatsApp_Image_2026-11-02_at_06.31.58_20dd0823.jpeg`}
              alt="Kelab Tenis Taiping Logo"
              referrerPolicy="no-referrer"
              className="w-6 h-6 rounded-[8px] object-cover ring-1 ring-slate-900/10 shrink-0"
            />
            <span>KELAB TENIS TAIPING — Tennis Booking & Rental Management · Created by KingNothing</span>
          </div>
          <span>Currency: Malaysian Ringgit (MYR) · Rain Cancellation Waiver Policy Active</span>
        </div>
      </footer>
    </div>
  );
}

export default function App() {
  return (
    <FirestoreErrorBoundary>
      <CourtBookingWorkspace />
    </FirestoreErrorBoundary>
  );
}
