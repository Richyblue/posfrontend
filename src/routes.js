/**
 * Application Routes Configuration
 *
 * Defines all protected routes in the application using React lazy loading
 * for code splitting and performance optimization.
 *
 * Each route object contains:
 * - path: URL path for the route
 * - name: Human-readable name for breadcrumbs
 * - element: Lazy-loaded React component
 * - exact: (optional) Requires exact path match
 *
 * @module routes
 */

import React from 'react'

// Dashboard
const Dashboard = React.lazy(() => import('./views/dashboard/Dashboard'))
const viewProduct = React.lazy(() => import('./product/viewProduct'))
const Products = React.lazy(() => import('./product/product'))
// const Pos = React.lazy(() => import('./pos/posPage'))

// Base
const Bin = React.lazy(() => import('./product/RecycleBin'))
const Expense = React.lazy(() => import('./expense/AddExpense'))
const viewExpense = React.lazy(() => import('./expense/ExpenseList'))
const Staff = React.lazy(() => import('./staff/AddStaff'))
const vStaff = React.lazy(() => import('./staff/ViewStaff'))
const EditStaff = React.lazy(() => import('./staff/editStaff'))
const Service = React.lazy(() => import('./service/CreateService'))
const viewService = React.lazy(() => import('./service/ViewServices'))
const Customer = React.lazy(() => import('./customers/CreateCustomer'))
const viewCustomer = React.lazy(() => import('./customers/ViewCustomers'))
const EditCustomer = React.lazy(() => import('./customers/EditCustomer'))
const EditService = React.lazy(() => import('./service/EditService'))
const LoyaltyCard = React.lazy(() => import('./customers/LoyaltyCards'))
const Commission = React.lazy(() => import('./staff/Commission'))
const Reports = React.lazy(() => import('./pos/Report'))
const Settings = React.lazy(() => import('./Settings'))
const Logout = React.lazy(() => import('./auth/logout'))

// Buttons
const editProduct = React.lazy(() => import('./product/editProduct'))
const salesReport = React.lazy(() => import('./pos/salesReport'))
const ManualSalesApproval = React.lazy(() => import('./pos/ManualSalesApproval'))
const returnSales = React.lazy(() => import('./pos/Returns'))
const serviceReports = React.lazy(() => import('./pos/ServiceProverderReport'))
//Forms
const attendanceDashboard = React.lazy(() => import('./staff/AttendanceDashboard'))
const businessHours = React.lazy(() => import('./staff/BusinessHours'))
const staffPenalties = React.lazy(() => import('./staff/StaffPenalties'))
const serviceCommission = React.lazy(() => import('./staff/ServiceCommission'))
const InputGroup = React.lazy(() => import('./views/forms/input-group/InputGroup'))
const Layout = React.lazy(() => import('./views/forms/layout/Layout'))
const Range = React.lazy(() => import('./views/forms/range/Range'))
const Select = React.lazy(() => import('./views/forms/select/Select'))
const Validation = React.lazy(() => import('./views/forms/validation/Validation'))

const Charts = React.lazy(() => import('./views/charts/Charts'))

// Icons
const CoreUIIcons = React.lazy(() => import('./views/icons/coreui-icons/CoreUIIcons'))
const Flags = React.lazy(() => import('./views/icons/flags/Flags'))
const Brands = React.lazy(() => import('./views/icons/brands/Brands'))

// Notifications
const Alerts = React.lazy(() => import('./views/notifications/alerts/Alerts'))
const Badges = React.lazy(() => import('./views/notifications/badges/Badges'))
const Modals = React.lazy(() => import('./views/notifications/modals/Modals'))

/**
 * Array of route configuration objects
 *
 * @type {Array<Object>}
 * @property {string} path - URL path pattern
 * @property {string} name - Display name for breadcrumbs and navigation
 * @property {React.LazyExoticComponent} element - Lazy-loaded component
 * @property {boolean} [exact] - Whether to match path exactly
 *
 * @example
 * // Route renders when URL matches '/dashboard'
 * { path: '/dashboard', name: 'Dashboard', element: Dashboard }
 *
 * @example
 * // Route with exact match required
 * { path: '/base', name: 'Base', element: Cards, exact: true }
 */
export const routes = [
  { path: '/', exact: true, name: 'Home' },
  {
    path: '/dashboard',
    name: 'Dashboard',
    element: Dashboard,
    roles: ['admin', 'manager'],
  },

  { path: '/charts', name: 'Charts', element: Charts },
  { path: '/forms/select', name: 'Select', element: Select },
  { path: '/setting', name: 'Settings', element: Settings, roles: ['admin', 'manager'] },
  { path: '/report', name: 'Report', element: Reports, roles: ['admin'] },
  { path: '/manual-sales-approval', name: 'Manual Sales Approval', element: ManualSalesApproval, roles: ['admin', 'manager'] },
  {
    path: '/commission',
    name: 'Commission',
    element: Commission,
    roles: ['admin', 'manager'],
  },

  {
    path: '/service-provider-report',
    name: 'Service Report',
    element: serviceReports,
    roles: ['admin', 'manager'],
  },
  {
    path: '/loyaltycard',
    name: 'Loyalty Card',
    element: LoyaltyCard,
    roles: ['admin', 'manager'],
  },
  {
    path: '/editService/:id',
    name: 'Edit Service',
    element: EditService,
    roles: ['admin', 'manager'],
  },
  {
    path: '/editCustomer/:id',
    name: 'Edit Customer',
    element: EditCustomer,
    roles: ['admin', 'manager'],
  },
  {
    path: '/viewCustomer',
    name: 'View Customer',
    element: viewCustomer,
    roles: ['admin', 'manager', 'cashier'],
  },
  {
    path: '/customer',
    exact: true,
    name: 'Customer',
    element: Customer,
    roles: ['admin', 'manager'],
  },
  {
    path: '/viewService',
    name: 'View Services',
    element: viewService,
    roles: ['admin', 'manager'],
  },
  {
    path: '/service',
    name: 'Services',
    element: Service,
    roles: ['admin', 'manager'],
  },
  { path: '/viewStaff', name: 'View Staff', element: vStaff, roles: ['admin', 'manager'] },
  { path: '/staff', name: 'Staff', element: Staff, roles: ['admin', 'manager'] },
  {
    path: '/editStaff/:id',
    name: 'Edit Staff',
    element: EditStaff,
    roles: ['admin', 'manager'],
  },
  { path: '/viewExpense', name: 'View Expense', element: viewExpense, roles: ['admin', 'manager'] },
  { path: '/expense', name: 'Expense', element: Expense, roles: ['admin', 'manager'] },
  { path: '/recycleBin', name: 'Bin', element: Bin, roles: ['admin', 'manager'] },
  {
    path: '/viewProduct',
    name: 'View Products',
    element: viewProduct,
    roles: ['admin', 'manager', 'cashier'],
  },
  {
    path: '/products',
    name: 'Products',
    element: Products,
    roles: ['admin', 'manager', 'cashier'],
  },
  { path: '/logout', name: 'Logout', element: Logout },
  {
    path: '/editProduct/:id',
    name: 'Edit Product',
    element: editProduct,
    roles: ['admin', 'manager'],
  },

  {
    path: '/salesReport',
    name: 'Sales Report',
    element: salesReport,
    roles: ['cashier', 'admin', 'manager'],
  },

  {
    path: '/returns',
    name: 'Return Sales',
    element: returnSales,
    roles: ['admin', 'manager'],
  },
  {
    path: '/attendanceDashboard',
    name: 'Attendance Dashboard',
    element: attendanceDashboard,
    roles: ['admin', 'manager'],
  },
  {
    path: '/businessHours',
    name: 'Business Hours',
    element: businessHours,
    roles: ['admin', 'manager'],
  },

  {
    path: '/staffPenalty',
    name: 'Staff Penalty',
    element: staffPenalties,
    roles: ['admin', 'manager'],
  },

  {
    path: '/serviceCommission',
    name: 'Service Commission Settings',
    element: serviceCommission,
    roles: ['admin', 'manager'],
  },

  // { path: '/pos', name: 'Pos', element: Pos },
]

export default routes
