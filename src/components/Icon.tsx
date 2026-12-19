import {
  Archive, AlertTriangle, Barcode, BarChart3, Bell, ChevronDown, ChevronRight, Pin,
  ClipboardCheck, Database, ExternalLink, Eye, Inbox, Info, LayoutDashboard,
  LogOut, Menu, Moon, Package, PackageCheck, Plus, Search, Send, SquarePlus, Sun, Truck,
  Trash2, Users, X, type LucideIcon,
} from 'lucide-react'

export type IconName =
  | 'dashboard' | 'items' | 'suppliers' | 'restock' | 'issue' | 'reports'
  | 'users' | 'audit' | 'approvals' | 'search' | 'add' | 'close'
  | 'notifications' | 'scan' | 'logout' | 'info' | 'warning' | 'moon' | 'sun'
  | 'chevron-down' | 'chevron-right' | 'external-link' | 'database'
  | 'box-check' | 'plus-box'
  | 'menu' | 'trash' | 'archive' | 'pin'

const icons: Record<IconName, LucideIcon> = {
  dashboard: LayoutDashboard,
  items: Package,
  suppliers: Truck,
  restock: Inbox,
  issue: Send,
  reports: BarChart3,
  users: Users,
  audit: Eye,
  approvals: ClipboardCheck,
  search: Search,
  add: Plus,
  close: X,
  notifications: Bell,
  moon: Moon,
  sun: Sun,
  scan: Barcode,
  logout: LogOut,
  info: Info,
  warning: AlertTriangle,
  'chevron-down': ChevronDown,
  'chevron-right': ChevronRight,
  'external-link': ExternalLink,
  database: Database,
  'box-check': PackageCheck,
  'plus-box': SquarePlus,
  menu: Menu,
  trash: Trash2,
  archive: Archive,
  pin: Pin,
}

export function Icon({ name, size = 20, className, title }: {
  name: IconName
  size?: number
  className?: string
  title?: string
}) {
  const LucideIcon = icons[name]

  return <LucideIcon
    className={`app-icon${className ? ` ${className}` : ''}`}
    size={size}
    strokeWidth={2}
    aria-label={title}
    aria-hidden={title ? undefined : true}
  />
}
