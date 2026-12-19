import type { ComponentType } from 'preact';
import {
  Apple, Baby, Bus, Car, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Download, Droplets, Ellipsis, ExternalLink, FileText,
  Flame, GraduationCap, HeartPulse, House, Info, Languages, Link, MapPin, Menu, Minus, Plug, Plus, ReceiptText, RotateCcw, School,
  Search, Sheet, Shirt, ShoppingBasket, Smartphone, Sofa, Sparkles, SprayCan, Ticket, TriangleAlert, Upload, User, UserRound, Users,
  Utensils, Wallet, Wifi, X, Zap, Smile, ChartBar, BookOpen, Database, Calculator, Check, Store, Tag, KeyRound, Trash2,
} from 'lucide-preact';
import type { CategoryKey } from '../engine/types';
import { CURRENCY_SYMBOL } from '../engine/fx';

export {
  Baby, Bus, Car, Check, ChevronDown, ChevronLeft, ChevronRight, CircleCheck, Download, Droplets, ExternalLink, FileText, Flame, House,
  Info, Languages, Link, MapPin, Menu, Minus, Plus, ReceiptText, RotateCcw, Search, Sheet, Smartphone, Sofa, Store, Tag, TriangleAlert,
  Upload, Users, Wifi, X, Zap, ChartBar, BookOpen, Database, Calculator, KeyRound, Trash2, User, Smile, Apple, GraduationCap,
};

type Icon = ComponentType<{ size?: number | string; class?: string; 'aria-hidden'?: boolean | 'true'; strokeWidth?: number }>;

/** Decorative icon: hidden from screen readers, the text next to it carries the meaning. */
export const Ico = ({ as: C, size = 18, class: cls }: { as: Icon; size?: number; class?: string }) => <C size={size} class={`ico ${cls ?? ''}`} aria-hidden="true" strokeWidth={1.9} />;

export const CAT_ICON: Record<CategoryKey, Icon> = {
  food: Apple, hygiene: SprayCan, housing: House, utilities: Plug, communication: Wifi, transport: Bus, education: School, childcare: Baby,
  health: HeartPulse, clothing: Shirt, personal: Sparkles, leisure: Ticket, restaurants: Utensils, misc: Ellipsis, furniture: Sofa,
};

export type StepId = 'where' | 'food' | 'housing' | 'bills' | 'school' | 'other' | 'furniture' | 'results';
export const STEPS: StepId[] = ['where', 'food', 'housing', 'bills', 'school', 'other', 'furniture', 'results'];
export const STEP_ICON: Record<StepId, Icon> = {
  where: MapPin, food: ShoppingBasket, housing: House, bills: Zap, school: GraduationCap, other: Wallet, furniture: Sofa, results: ReceiptText,
};

/** Avatar for a household member by age. */
export const memberIcon = (age: number): Icon => (age <= 2 ? Baby : age <= 12 ? Smile : age >= 65 ? UserRound : User);

/** Round badge with the currency's sign, e.g. ₺ or €. */
export function CurrencyBadge({ code, size = 'm' }: { code: string; size?: 's' | 'm' | 'l' }) {
  const sign = CURRENCY_SYMBOL[code] ?? code.slice(0, 1);
  return (
    <span class={`cur-badge cur-${size} ${sign.length > 2 ? 'cur-long' : ''}`} aria-hidden="true" dir="auto">
      {sign}
    </span>
  );
}
