import React, { useCallback, useEffect, useMemo, useState } from 'react'
import axios from 'axios'
import * as XLSX from 'xlsx'

import {
  CBadge,
  CButton,
  CCard,
  CCardBody,
  CCardHeader,
  CCol,
  CFormInput,
  CFormSelect,
  CInputGroup,
  CInputGroupText,
  CRow,
  CSpinner,
  CTable,
  CTableBody,
  CTableDataCell,
  CTableHead,
  CTableHeaderCell,
  CTableRow,
} from '@coreui/react'

import CIcon from '@coreui/icons-react'
import {
  cilCloudDownload,
  cilPeople,
  cilReload,
  cilSearch,
  cilMoney,
  cilCheckCircle,
  cilClock,
  cilBriefcase,
} from '@coreui/icons'

const ServiceProviderReport = () => {
  const API_URL = import.meta.env.VITE_BACKEND_URL

  const [loading, setLoading] = useState(false)
  const [sales, setSales] = useState([])
  const [report, setReport] = useState({})

  const [selectedProvider, setSelectedProvider] = useState('all')
  const [startDate, setStartDate] = useState('')
  const [endDate, setEndDate] = useState('')
  const [statusFilter, setStatusFilter] = useState('')
  const [search, setSearch] = useState('')

  const money = (value) =>
    `₦${Number(value || 0).toLocaleString('en-NG', {
      minimumFractionDigits: 2,
      maximumFractionDigits: 2,
    })}`

  const number = (value) => Number(value || 0)

  // Resolve staff names from the common Sequelize association shapes.
  // Some APIs return fullname/name, while others return firstName + lastName.
  const getStaffName = (staff) => {
    if (!staff) return '-'

    const user = staff.User || staff.user || staff.Staff?.User || staff.staff?.User || {}
    const firstName =
      staff.firstName || staff.firstname || user.firstName || user.firstname || ''
    const lastName =
      staff.lastName || staff.lastname || user.lastName || user.lastname || ''

    const fullName =
      staff.fullname ||
      staff.fullName ||
      staff.name ||
      user.fullname ||
      user.fullName ||
      user.name ||
      [firstName, lastName].filter(Boolean).join(' ')

    return String(fullName || '').trim() || '-'
  }

  const getCustomerName = (sale) =>
    sale?.Customer?.fullname || sale?.Customer?.name || sale?.customerName || 'Walk-in Customer'

  const getServiceName = (item) =>
    item?.Service?.name || item?.service?.name || item?.serviceName || item?.name || 'Service'

  const formatReportDate = (value) => {
    if (!value) return '-'

    // Preserve date-only values without timezone shifting.
    const raw = String(value)
    const dateOnly = raw.match(/^(\\d{4})-(\\d{2})-(\\d{2})$/)

    if (dateOnly) {
      const [, year, month, day] = dateOnly
      return new Date(Number(year), Number(month) - 1, Number(day)).toLocaleDateString('en-NG')
    }

    const date = new Date(value)
    return Number.isNaN(date.getTime()) ? '-' : date.toLocaleDateString('en-NG')
  }

  const getCommissions = (sale) => {
    const value = sale?.Commissions || sale?.commissions || sale?.Commission || sale?.commission || []
    return Array.isArray(value) ? value : value ? [value] : []
  }

  const getReturns = (sale) =>
    sale?.SalesReturns || sale?.salesReturns || sale?.SalesReturn || sale?.salesReturn || []

  const getReturnItems = (sale) =>
    getReturns(sale).flatMap((record) => record?.ReturnItems || record?.returnItems || [])

  // Match the main Report.jsx return calculation: returns are tracked by
  // ServiceId and the returned value is calculated from returned quantity
  // multiplied by the original service-line unit price.
  const getReturnedQuantityForItem = (sale, item) => {
    return getReturnItems(sale)
      .filter(
        (returned) =>
          returned.itemType === 'service' &&
          Number(returned.ServiceId) === Number(item.ServiceId),
      )
      .reduce((sum, returned) => sum + number(returned.quantity), 0)
  }

  const getReturnedAmountForItem = (sale, item) => {
    const quantity = number(item.quantity)
    const subtotal = number(item.subtotal)
    const unitPrice = quantity > 0 ? subtotal / quantity : 0
    return Math.min(getReturnedQuantityForItem(sale, item), quantity) * unitPrice
  }

  /*
   * Match commission records to a specific service line.
   *
   * SaleItemId is the preferred relationship.
   * Legacy ServiceId matching is used only where it is
   * unambiguous within the transaction.
   */
  const getItemCommissions = (sale, item, serviceItems) => {
    const commissions = getCommissions(sale)

    const exactMatches = commissions.filter((commission) => {
      return Number(commission.SaleItemId || commission.saleItemId) === Number(item.id)
    })

    if (exactMatches.length) {
      return exactMatches
    }

    const sameServiceLines = serviceItems.filter(
      (line) => Number(line.ServiceId) === Number(item.ServiceId),
    )

    if (sameServiceLines.length !== 1) {
      return []
    }

    return commissions.filter((commission) => {
      return (
        !commission.SaleItemId &&
        !commission.saleItemId &&
        Number(commission.ServiceId || commission.serviceId) === Number(item.ServiceId)
      )
    })
  }

  /*
   * Resolve the provider ID for a service line.
   *
   * Priority:
   * 1. SaleItem.ServiceProviderId
   * 2. Exact SaleItem commission StaffId
   * 3. Legacy sale-level ServiceProviderId
   *
   * Product lines are never included.
   */
  const getItemProviderId = (sale, item, commissions) => {
    const directStaff =
      item.ServiceProvider ||
      item.serviceProvider ||
      item.Staff ||
      item.staff

    const directId =
      item.ServiceProviderId ||
      item.serviceProviderId ||
      item.staffId ||
      item.StaffId ||
      directStaff?.id ||
      directStaff?.staffId

    if (directId) return String(directId)

    const commissionStaffIds = [
      ...new Set(
        commissions
          .map(
            (commission) =>
              commission.StaffId ||
              commission.staffId ||
              commission.Staff?.id ||
              commission.staff?.id,
          )
          .filter(Boolean)
          .map(String),
      ),
    ]

    if (commissionStaffIds.length === 1) {
      return commissionStaffIds[0]
    }

    if (sale.ServiceProviderId) {
      return String(sale.ServiceProviderId)
    }

    if (sale.ServiceProvider?.id) {
      return String(sale.ServiceProvider.id)
    }

    return null
  }

  const getProviderDetails = (sale, item, providerId, commissions) => {
    const directStaff =
      item.ServiceProvider ||
      item.serviceProvider ||
      item.Staff ||
      item.staff

    if (
      directStaff &&
      String(directStaff.id || directStaff.staffId) === String(providerId)
    ) {
      return {
        id: String(providerId),
        name: getStaffName(directStaff),
        position: directStaff.position || directStaff.jobTitle || '-',
      }
    }

    const matchingCommission = commissions.find((commission) => {
      const commissionStaffId =
        commission.StaffId ||
        commission.staffId ||
        commission.Staff?.id ||
        commission.staff?.id

      return String(commissionStaffId) === String(providerId)
    })

    if (matchingCommission) {
      const commissionStaff =
        matchingCommission.Staff ||
        matchingCommission.staff ||
        matchingCommission.ServiceProvider ||
        matchingCommission.serviceProvider

      const commissionName =
        matchingCommission.staffName ||
        matchingCommission.staffFullName ||
        matchingCommission.providerName ||
        getStaffName(commissionStaff)

      if (commissionName && commissionName !== '-') {
        return {
          id: String(providerId),
          name: commissionName,
          position:
            matchingCommission.staffPosition ||
            commissionStaff?.position ||
            commissionStaff?.jobTitle ||
            '-',
        }
      }
    }

    const saleStaff =
      sale.ServiceProvider ||
      sale.serviceProvider ||
      sale.Staff ||
      sale.staff

    if (
      saleStaff &&
      String(saleStaff.id || saleStaff.staffId) === String(providerId)
    ) {
      return {
        id: String(providerId),
        name: getStaffName(saleStaff),
        position: saleStaff.position || saleStaff.jobTitle || '-',
      }
    }

    const itemName =
      item.staffName ||
      item.staffFullName ||
      item.providerName ||
      item.serviceProviderName

    return {
      id: String(providerId),
      name: itemName || 'Name unavailable',
      position: '-',
    }
  }

  /*
   * Convert each transaction into provider-specific service rows.
   *
   * A transaction with multiple providers generates separate
   * rows for each provider.
   */
  const providerRows = useMemo(() => {
    const rows = []

    sales.forEach((sale) => {
      const allItems = sale.SaleItems || sale.saleItems || []

      const serviceItems = allItems.filter(
        (item) =>
          item.itemType === 'service' ||
          item.saleType === 'service' ||
          item.Service ||
          item.service,
      )

      const invoice = sale.invoiceNumber || sale.receiptNumber || `#${sale.id}`

      serviceItems.forEach((item) => {
        const commissions = getItemCommissions(sale, item, serviceItems)

        const providerId = getItemProviderId(sale, item, commissions)

        if (!providerId) return

        const provider = getProviderDetails(sale, item, providerId, commissions)

        const quantity = number(item.quantity) || 1
        const originalAmount = number(item.subtotal)
        const returnedQuantity = Math.min(getReturnedQuantityForItem(sale, item), quantity)
        const returnedAmount = getReturnedAmountForItem(sale, item)
        const remainingQuantity = Math.max(quantity - returnedQuantity, 0)
        const unitPrice = quantity > 0 ? originalAmount / quantity : 0
        const netServiceAmount = remainingQuantity * unitPrice

        const providerCommissions = commissions.filter((commission) => {
          const staffId =
            commission.StaffId || commission.staffId || commission.Staff?.id || commission.staff?.id
          return String(staffId) === String(providerId)
        })

        // Same commission basis as Report.jsx: currentCommissionAmount takes
        // precedence, with commissionAmount as the legacy fallback.
        const earnedCommission = providerCommissions.reduce(
          (sum, commission) =>
            sum + number(commission.currentCommissionAmount ?? commission.commissionAmount),
          0,
        )

        // Report.jsx records actual paid value separately. Pending commission
        // is the outstanding Staff Share; do not infer payment from earned - paid.
        const paidCommission = providerCommissions.reduce(
          (sum, commission) => sum + number(commission.paidAmount),
          0,
        )

        const outstandingCommission = providerCommissions
          .filter((commission) => String(commission.status || '').toLowerCase() === 'pending')
          .reduce(
            (sum, commission) =>
              sum + number(commission.currentCommissionAmount ?? commission.commissionAmount),
            0,
          )

        // Main Report.jsx deducts the full earned commission, whether paid or pending.
        const ownerShare = Math.max(netServiceAmount - earnedCommission, 0)

        rows.push({
          key: `${sale.id}-${item.id}-${providerId}`,
          saleId: sale.id,
          saleItemId: item.id,
          providerId,
          providerName: provider.name,
          providerPosition: provider.position,

          invoice,
          customer: getCustomerName(sale),

          service: getServiceName(item),

          quantity,
          returnedQuantity,
          remainingQuantity,

          serviceType: item.serviceType || item.ServiceType || 'in_salon',

          originalAmount,
          returnedAmount,
          serviceAmount: netServiceAmount,

          commissionRate: commissions.length ? number(commissions[0].commissionRate) : 0,

          earnedCommission,
          paidCommission,
          outstandingCommission,
          ownerShare,

          // Keep the original system-entry date unchanged.
          date: sale.createdAt,
          createdAt: sale.createdAt,

          // Only approved manual backdated sales should have this value.
          transactionDate: sale.transactionDate || sale.TransactionDate || null,
          isBackdated: Boolean(sale.transactionDate || sale.TransactionDate),
          status: sale.status || 'completed',
          approvalStatus: sale.approvalStatus || 'approved',

          returnStatus:
            returnedAmount > 0
              ? returnedAmount >= originalAmount
                ? 'Fully returned'
                : 'Partially returned'
              : 'Not returned',
        })
      })
    })

    return rows
  }, [sales])

  /*
   * Build provider tabs using staff IDs rather than names.
   * This prevents duplicate staff names from being merged.
   */
  const providers = useMemo(() => {
    const map = new Map()

    providerRows.forEach((row) => {
      if (!map.has(row.providerId)) {
        map.set(row.providerId, {
          id: row.providerId,
          name: row.providerName,
          position: row.providerPosition,
        })
      }
    })

    return Array.from(map.values()).sort((a, b) => a.name.localeCompare(b.name))
  }, [providerRows])

  const filteredRows = useMemo(() => {
    return providerRows.filter((row) => {
      const matchesProvider =
        selectedProvider === 'all' || row.providerId === String(selectedProvider)

      const matchesSearch =
        !search ||
        [row.invoice, row.customer, row.service, row.providerName]
          .join(' ')
          .toLowerCase()
          .includes(search.toLowerCase())

      const matchesStatus = !statusFilter || row.status.toLowerCase() === statusFilter.toLowerCase()

      return matchesProvider && matchesSearch && matchesStatus
    })
  }, [providerRows, selectedProvider, search, statusFilter])

  /*
   * KPI calculations use provider-specific service rows only.
   *
   * Transaction count uses distinct Sale IDs, so a transaction
   * containing several services for one provider counts once.
   */
  const kpis = useMemo(() => {
    const transactions = new Set(filteredRows.map((row) => String(row.saleId)))

    const totalServiceSales = filteredRows.reduce((sum, row) => sum + row.serviceAmount, 0)

    const totalReturns = filteredRows.reduce((sum, row) => sum + row.returnedAmount, 0)

    const totalServices = filteredRows.reduce((sum, row) => sum + row.remainingQuantity, 0)

    const earnedCommission = filteredRows.reduce((sum, row) => sum + row.earnedCommission, 0)

    const paidCommission = filteredRows.reduce((sum, row) => sum + row.paidCommission, 0)

    const outstandingCommission = filteredRows.reduce(
      (sum, row) => sum + row.outstandingCommission,
      0,
    )

    const ownerShare = filteredRows.reduce((sum, row) => sum + row.ownerShare, 0)

    return {
      totalServiceSales,
      totalReturns,
      totalTransactions: transactions.size,
      totalServices,
      earnedCommission,
      paidCommission,
      outstandingCommission,
      ownerShare,
    }
  }, [filteredRows])

  const getSalesReport = useCallback(async () => {
    try {
      setLoading(true)

      const token = localStorage.getItem('token')

      const response = await axios.get(`${API_URL}api/v1/report`, {
        params: {
          startDate,
          endDate,
          status: statusFilter,
        },
        headers: {
          Authorization: `Bearer ${token}`,
        },
      })

      const result = response.data || {}

      setReport(result)
      setSales(result.sales || [])
    } catch (error) {
      console.error('SERVICE PROVIDER REPORT ERROR:', error)

      alert(error.response?.data?.message || 'Unable to load service provider report.')
    } finally {
      setLoading(false)
    }
  }, [API_URL, startDate, endDate, statusFilter])

  useEffect(() => {
    getSalesReport()
  }, [getSalesReport])

  const exportExcel = () => {
    const exportData = filteredRows.map((row) => ({
      'Service Provider': row.providerName,
      'Staff ID': row.providerId,
      Invoice: row.invoice,
      Customer: row.customer,
      Service: row.service,
      Quantity: row.quantity,
      'Returned Quantity': row.returnedQuantity,
      'Remaining Quantity': row.remainingQuantity,
      'Original Service Amount': row.originalAmount,
      'Returned Amount': row.returnedAmount,
      'Net Service Sales': row.serviceAmount,
      'Commission Rate (%)': row.commissionRate,
      'Commission Earned': row.earnedCommission,
      'Commission Paid': row.paidCommission,
      'Outstanding Commission': row.outstandingCommission,
      "Owner's Share": row.ownerShare,
      'Service Mode': row.serviceType === 'home_service' ? 'Home Service' : 'In-Salon',
      Status: row.status,
      'Created At': row.createdAt ? new Date(row.createdAt).toLocaleString('en-NG') : '-',
      'Transaction Date': row.transactionDate ? formatReportDate(row.transactionDate) : '-',
      'Sale Entry Type': row.isBackdated ? 'Backdated Sale' : 'Regular POS Sale',
    }))

    const worksheet = XLSX.utils.json_to_sheet(exportData)

    const workbook = XLSX.utils.book_new()

    XLSX.utils.book_append_sheet(workbook, worksheet, 'Service Provider Report')

    XLSX.writeFile(workbook, 'ServiceProviderReport.xlsx')
  }

  const selectedProviderName =
    selectedProvider === 'all'
      ? 'All Service Providers'
      : providers.find((provider) => provider.id === String(selectedProvider))?.name ||
        'Service Provider'

  const kpiCards = [
    {
      label: 'Service Sales',
      value: money(kpis.totalServiceSales),
      icon: cilMoney,
      color: 'primary',
    },
    {
      label: 'Transactions',
      value: kpis.totalTransactions.toLocaleString(),
      icon: cilBriefcase,
      color: 'info',
    },
    {
      label: 'Services Rendered',
      value: kpis.totalServices.toLocaleString(),
      icon: cilPeople,
      color: 'secondary',
    },
    {
      label: 'Commission Earned',
      value: money(kpis.earnedCommission),
      icon: cilMoney,
      color: 'success',
    },
    {
      label: 'Commission Paid',
      value: money(kpis.paidCommission),
      icon: cilCheckCircle,
      color: 'success',
    },
    {
      label: 'Outstanding Commission',
      value: money(kpis.outstandingCommission),
      icon: cilClock,
      color: 'warning',
    },
    {
      label: "Owner's Share",
      value: money(kpis.ownerShare),
      icon: cilMoney,
      color: 'success',
    },
    {
      label: 'Returns / Reversals',
      value: money(kpis.totalReturns),
      icon: cilReload,
      color: 'danger',
    },
  ]

  return (
    <div className="service-provider-report">
      {/* HEADER */}
      <CCard className="border-0 shadow-sm mb-4">
        <CCardBody className="p-4">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-3">
            <div>
              <div className="text-primary fw-bold small text-uppercase mb-1">
                Performance Analytics
              </div>

              <h4 className="fw-bold mb-1">Service Provider Report</h4>

              <p className="text-medium-emphasis mb-0">
                Individual service sales, commissions and owner revenue breakdown.
              </p>
            </div>

            <div className="d-flex gap-2 flex-wrap">
              <CButton
                color="secondary"
                variant="outline"
                onClick={getSalesReport}
                disabled={loading}
              >
                <CIcon icon={cilReload} className="me-2" />
                Refresh
              </CButton>

              <CButton color="success" onClick={exportExcel} disabled={!filteredRows.length}>
                <CIcon icon={cilCloudDownload} className="me-2" />
                Export Excel
              </CButton>
            </div>
          </div>
        </CCardBody>
      </CCard>

      {/* FILTERS */}
      <CCard className="border-0 shadow-sm mb-4">
        <CCardBody>
          <CRow className="g-3 align-items-end">
            <CCol xs={12} md={3}>
              <label className="form-label fw-semibold">Start Date</label>

              <CFormInput
                type="date"
                value={startDate}
                onChange={(e) => setStartDate(e.target.value)}
              />
            </CCol>

            <CCol xs={12} md={3}>
              <label className="form-label fw-semibold">End Date</label>

              <CFormInput
                type="date"
                value={endDate}
                onChange={(e) => setEndDate(e.target.value)}
              />
            </CCol>

            <CCol xs={12} md={3}>
              <label className="form-label fw-semibold">Transaction Status</label>

              <CFormSelect value={statusFilter} onChange={(e) => setStatusFilter(e.target.value)}>
                <option value="">All Statuses</option>
                <option value="completed">Completed</option>
                <option value="refunded">Refunded</option>
              </CFormSelect>
            </CCol>

            <CCol xs={12} md={3}>
              <label className="form-label fw-semibold">Search</label>

              <CInputGroup>
                <CInputGroupText>
                  <CIcon icon={cilSearch} />
                </CInputGroupText>

                <CFormInput
                  placeholder="Invoice, customer or service..."
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                />
              </CInputGroup>
            </CCol>
          </CRow>
        </CCardBody>
      </CCard>

      {/* PROVIDER TABS */}
      <CCard className="border-0 shadow-sm mb-4">
        <CCardBody>
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
            <div>
              <h6 className="fw-bold mb-1">Service Providers</h6>

              <small className="text-medium-emphasis">
                Select a provider to view only their assigned service records.
              </small>
            </div>

            <CBadge color="primary" className="px-3 py-2">
              {providers.length} Providers
            </CBadge>
          </div>

          <div className="service-provider-tabs">
            <button
              type="button"
              className={`provider-tab ${selectedProvider === 'all' ? 'active' : ''}`}
              onClick={() => setSelectedProvider('all')}
            >
              <CIcon icon={cilPeople} className="me-2" />
              All Providers
            </button>

            {providers.map((provider) => (
              <button
                type="button"
                key={provider.id}
                className={`provider-tab ${selectedProvider === provider.id ? 'active' : ''}`}
                onClick={() => setSelectedProvider(provider.id)}
              >
                {provider.name}
              </button>
            ))}
          </div>
        </CCardBody>
      </CCard>

      {/* SELECTED PROVIDER */}
      <div className="d-flex justify-content-between align-items-center flex-wrap gap-2 mb-3">
        <div>
          <h5 className="fw-bold mb-1">{selectedProviderName}</h5>

          <small className="text-medium-emphasis">
            {filteredRows.length} service record(s) found
          </small>
        </div>
      </div>

      {/* KPI CARDS */}
      <CRow className="g-3 mb-4">
        {kpiCards.map((card) => (
          <CCol xs={12} sm={6} lg={3} key={card.label}>
            <CCard className="border-0 shadow-sm h-100 provider-kpi-card">
              <CCardBody>
                <div className="d-flex justify-content-between align-items-start gap-2">
                  <div>
                    <div className="text-medium-emphasis small mb-2">{card.label}</div>

                    <h5 className="fw-bold mb-0">{card.value}</h5>
                  </div>

                  <div className={`provider-kpi-icon text-${card.color}`}>
                    <CIcon icon={card.icon} size="xl" />
                  </div>
                </div>
              </CCardBody>
            </CCard>
          </CCol>
        ))}
      </CRow>

      {/* SERVICE DETAILS TABLE */}
      <CCard className="border-0 shadow-sm mb-4">
        <CCardHeader className="bg-white py-3">
          <div className="d-flex justify-content-between align-items-center flex-wrap gap-2">
            <div>
              <h6 className="fw-bold mb-1">Service Transaction Breakdown</h6>

              <small className="text-medium-emphasis">
                Each row represents a service assigned to its provider.
              </small>
            </div>

            <CBadge color="info">{filteredRows.length} Records</CBadge>
          </div>
        </CCardHeader>

        <CCardBody className="p-0">
          {loading ? (
            <div className="text-center py-5">
              <CSpinner color="primary" />

              <p className="text-medium-emphasis mt-3 mb-0">Loading service provider report...</p>
            </div>
          ) : (
            <CTable hover responsive className="mb-0 provider-report-table">
              <CTableHead color="light">
                <CTableRow>
                  <CTableHeaderCell>Transaction</CTableHeaderCell>
                  <CTableHeaderCell>Customer</CTableHeaderCell>
                  {selectedProvider === 'all' && <CTableHeaderCell>Provider</CTableHeaderCell>}
                  <CTableHeaderCell>Service</CTableHeaderCell>
                  <CTableHeaderCell>Mode</CTableHeaderCell>
                  <CTableHeaderCell>Qty</CTableHeaderCell>
                  <CTableHeaderCell>Service Sales</CTableHeaderCell>
                  <CTableHeaderCell>Commission</CTableHeaderCell>
                  <CTableHeaderCell>Paid</CTableHeaderCell>
                  <CTableHeaderCell>Outstanding</CTableHeaderCell>
                  <CTableHeaderCell>Owner Share</CTableHeaderCell>
                  <CTableHeaderCell>Status</CTableHeaderCell>
                  <CTableHeaderCell>Created At</CTableHeaderCell>
                  <CTableHeaderCell>Transaction Date</CTableHeaderCell>
                </CTableRow>
              </CTableHead>

              <CTableBody>
                {filteredRows.length ? (
                  filteredRows.map((row) => (
                    <CTableRow key={row.key}>
                      <CTableDataCell>
                        <strong className="text-primary">{row.invoice}</strong>
                      </CTableDataCell>

                      <CTableDataCell>{row.customer}</CTableDataCell>

                      {selectedProvider === 'all' && (
                        <CTableDataCell>
                          <strong>{row.providerName}</strong>
                          <div className="small text-medium-emphasis">ID: {row.providerId}</div>
                        </CTableDataCell>
                      )}

                      <CTableDataCell>
                        <strong>{row.service}</strong>

                        {row.returnedAmount > 0 && (
                          <div className="small text-danger">
                            Returned: {money(row.returnedAmount)}
                          </div>
                        )}
                      </CTableDataCell>

                      <CTableDataCell>
                        <CBadge color="info">
                          {row.serviceType === 'home_service' ? 'Home Service' : 'In-Salon'}
                        </CBadge>
                      </CTableDataCell>

                      <CTableDataCell>
                        {row.remainingQuantity}
                        {row.returnedQuantity > 0 && (
                          <div className="small text-danger">-{row.returnedQuantity} returned</div>
                        )}
                      </CTableDataCell>

                      <CTableDataCell className="fw-semibold">
                        {money(row.serviceAmount)}
                      </CTableDataCell>

                      <CTableDataCell>{money(row.earnedCommission)}</CTableDataCell>

                      <CTableDataCell className="text-success">
                        {money(row.paidCommission)}
                      </CTableDataCell>

                      <CTableDataCell className="text-warning fw-semibold">
                        {money(row.outstandingCommission)}
                      </CTableDataCell>

                      <CTableDataCell className="text-success fw-semibold">
                        {money(row.ownerShare)}
                      </CTableDataCell>

                      <CTableDataCell>
                        <CBadge
                          color={
                            row.status === 'completed'
                              ? 'success'
                              : row.status === 'refunded'
                                ? 'danger'
                                : 'secondary'
                          }
                        >
                          {row.status}
                        </CBadge>

                        {row.returnedAmount > 0 && (
                          <div className="small text-danger mt-1">{row.returnStatus}</div>
                        )}
                      </CTableDataCell>

                      <CTableDataCell className="text-nowrap">
                        {formatReportDate(row.createdAt)}
                      </CTableDataCell>

                      <CTableDataCell className="text-nowrap">
                        {row.transactionDate ? (
                          <>
                            <div>{formatReportDate(row.transactionDate)}</div>
                            {row.isBackdated && (
                              <CBadge color="warning" className="mt-1">
                                BACKDATED SALE
                              </CBadge>
                            )}
                          </>
                        ) : (
                          '—'
                        )}
                      </CTableDataCell>
                    </CTableRow>
                  ))
                ) : (
                  <CTableRow>
                    <CTableDataCell
                      colSpan={selectedProvider === 'all' ? 14 : 13}
                      className="text-center py-5"
                    >
                      <CIcon icon={cilSearch} size="3xl" className="text-medium-emphasis mb-3" />

                      <h6 className="fw-bold">No service records found</h6>

                      <p className="text-medium-emphasis mb-0">
                        Try changing your date range, provider or search filters.
                      </p>
                    </CTableDataCell>
                  </CTableRow>
                )}
              </CTableBody>
            </CTable>
          )}
        </CCardBody>
      </CCard>

      {/* FOOTER SUMMARY */}
      <CCard className="border-0 shadow-sm">
        <CCardBody>
          <CRow className="g-3">
            <CCol xs={12} md={4}>
              <div className="provider-summary-box">
                <small>Total Service Sales</small>
                <h5>{money(kpis.totalServiceSales)}</h5>
              </div>
            </CCol>

            <CCol xs={12} md={4}>
              <div className="provider-summary-box">
                <small>Total Commission Earned</small>
                <h5>{money(kpis.earnedCommission)}</h5>
              </div>
            </CCol>

            <CCol xs={12} md={4}>
              <div className="provider-summary-box">
                <small>Owner's Share</small>
                <h5 className="text-success">{money(kpis.ownerShare)}</h5>
              </div>
            </CCol>
          </CRow>

          <div className="small text-medium-emphasis mt-3">
            Figures are based on the service lines assigned to the selected provider. Product
            revenue is excluded from provider sales.
          </div>
        </CCardBody>
      </CCard>

      <style>{`
        .service-provider-report {
          width: 100%;
        }

        .service-provider-tabs {
          display: flex;
          align-items: center;
          gap: 8px;
          overflow-x: auto;
          padding: 4px 2px 10px;
        }

        .provider-tab {
          flex: 0 0 auto;
          border: 1px solid #e4e8ef;
          border-radius: 9px;
          background: #fff;
          color: #596579;
          padding: 9px 15px;
          font-size: .83rem;
          font-weight: 600;
          transition: all .2s ease;
        }

        .provider-tab:hover {
          border-color: #321fdb;
          color: #321fdb;
        }

        .provider-tab.active {
          background: #321fdb;
          border-color: #321fdb;
          color: #fff;
          box-shadow: 0 4px 12px rgba(50,31,219,.16);
        }

        .provider-kpi-card {
          border-radius: 12px;
          transition: transform .2s ease, box-shadow .2s ease;
        }

        .provider-kpi-card:hover {
          transform: translateY(-2px);
          box-shadow: 0 8px 22px rgba(15,23,42,.08) !important;
        }

        .provider-kpi-icon {
          width: 42px;
          height: 42px;
          border-radius: 11px;
          background: #f4f5fa;
          display: flex;
          align-items: center;
          justify-content: center;
        }

        .provider-report-table th {
          white-space: nowrap;
          font-size: .72rem;
          text-transform: uppercase;
          letter-spacing: .035em;
          color: #687386;
          font-weight: 700;
        }

        .provider-report-table td {
          padding-top: .9rem;
          padding-bottom: .9rem;
          font-size: .82rem;
          vertical-align: middle;
        }

        .provider-summary-box {
          padding: 1rem;
          background: #f7f8fc;
          border: 1px solid #edf0f5;
          border-radius: 10px;
          height: 100%;
        }

        .provider-summary-box small {
          color: #7b8495;
          display: block;
          margin-bottom: .4rem;
        }

        .provider-summary-box h5 {
          font-weight: 800;
          margin: 0;
        }
      `}</style>
    </div>
  )
}

export default ServiceProviderReport
