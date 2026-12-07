import { Navigate, Route, Routes, useNavigate } from "react-router";

import { ROUTES } from "./routes.js";

import { AdminDashboardPage } from "../features/statistics/AdminDashboardPage.jsx";
import { VisitStatisticsPage } from "../features/statistics/VisitStatisticsPage.jsx";
import { DoctorStatisticsPage } from "../features/statistics/DoctorStatisticsPage.jsx";
import { DepartmentStatisticsPage } from "../features/statistics/DepartmentStatisticsPage.jsx";
import { ParaclinicalStatisticsPage } from "../features/statistics/ParaclinicalStatisticsPage.jsx";
import { RevenueStatisticsPage } from "../features/statistics/RevenueStatisticsPage.jsx";
import { DiagnosisStatisticsPage } from "../features/statistics/DiagnosisStatisticsPage.jsx";
import { AccountManagementPage } from "../features/accounts/AccountManagementPage.jsx";
import { DepartmentManagementPage } from "../features/departments/DepartmentManagementPage.jsx";
import { ServiceManagementPage } from "../features/services/ServiceManagementPage.jsx";
import { ScheduleManagementPage } from "../features/schedules/ScheduleManagementPage.jsx";
import { HospitalInformationPage } from "../features/facility/HospitalInformationPage.jsx";
import { LabParameterManagementPage } from "../features/services/LabParameterManagementPage.jsx";
import { MedicineManagementPage } from "../features/medicines/MedicineManagementPage.jsx";
import { RecordArchivePage } from "../features/records/RecordArchivePage.jsx";
import { AuditLogPage } from "../features/auditLog/AuditLogPage.jsx";

import DashboardLayout from "../layouts/DashboardLayout.jsx";
import ProtectRoute from "./ProtectRoute.jsx";
import NotFound from "./NotFound.jsx";

import CashierOverviewPage from "../features/payments/CashierOverviewPage.jsx";
import PaymentManagementPage from "../features/payments/PaymentManagementPage.jsx";
import PaymentDetailPage from "../features/payments/PaymentDetailPage.jsx";
import PaymentHistoryPage from "../features/payments/PaymentHistoryPage.jsx";
import HomeRedirect from "./HomeRedirect.jsx";
import ReceptionistPatientsPage from "../features/patients/ReceptionistPatientsPage.jsx";
import ReceptionistAppointmentsPage from "../features/visits/ReceptionistAppointmentsPage.jsx";
import ReceptionistCreatePatientPage from "../features/patients/ReceptionistCreatePatientPage.jsx";
import ReceptionistVisitRegisterPage from "../features/visits/ReceptionistVisitRegisterPage.jsx";
import ReceptionistPatientDetailPage from "../features/patients/ReceptionistPatientDetailPage.jsx";
import ReceptionistUpdatePatientPage from "../features/patients/ReceptionistUpdatePatientPage.jsx";
import ReceptionistRoomQueuePage from "../features/visits/ReceptionistRoomQueuePage.jsx";
import PaymentResultPage from "../features/payments/PaymentResultPage.jsx";
import DoctorWaitingListPage from "../features/clinical/DoctorWaitingListPage.jsx";
import ClinicalExaminationPage from "../features/clinical/ClinicalExaminationPage.jsx";
import { ExaminedPatientsPage } from "../features/clinical/ExaminedPatientsPage.jsx";
import { MedicalRecordsPage } from "../features/records/MedicalRecordsPage.jsx";
import { MedicalRecordDetailPage } from "../features/records/MedicalRecordDetailPage.jsx";
import OwnProfilePage from "../features/profile/OwnProfilePage.jsx";
import { TechnicianDashboardPage } from "../features/technician/TechnicianDashboardPage.jsx";
import { TechnicianQueuePage } from "../features/technician/TechnicianQueuePage.jsx";
import { ParaclinicalResultListPage } from "../features/technician/ParaclinicalResultListPage.jsx";
import { ParaclinicalResultPage } from "../features/technician/ParaclinicalResultPage.jsx";

export function AppRoutes({
  session,
  account,
  notice,
  onLogout,
  onChangePassword,
}) {
  const navigate = useNavigate();

  return (
    <Routes>
      <Route path="/" element={<HomeRedirect session={session} />} />
      <Route path={ROUTES.LOGIN} element={<HomeRedirect session={session} />} />

      {/* ADMIN */}
      <Route element={<ProtectRoute session={session} requiredRole="ADMIN" />}>
        <Route path="/admin">
          <Route
            index
            element={<Navigate to={ROUTES.ADMIN.DASHBOARD} replace />}
          />

          <Route
            path="dashboard"
            element={
              <AdminDashboardPage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="reports/diagnoses"
            element={
              <DiagnosisStatisticsPage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="reports/revenue"
            element={
              <RevenueStatisticsPage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="reports/paraclinical"
            element={
              <ParaclinicalStatisticsPage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="reports/departments"
            element={
              <DepartmentStatisticsPage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="reports/doctors"
            element={
              <DoctorStatisticsPage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="reports"
            element={
              <VisitStatisticsPage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="accounts/*"
            element={
              <AccountManagementPage
                currentAdmin={session.account}
                notice={notice}
                accountApi={account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="profile"
            element={
              <AccountManagementPage
                currentAdmin={session.account}
                notice={notice}
                accountApi={account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="departments"
            element={
              <DepartmentManagementPage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="rooms"
            element={<Navigate to="/admin/departments" replace />}
          />

          <Route
            path="services/*"
            element={
              <ServiceManagementPage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="schedules"
            element={
              <ScheduleManagementPage
                currentAdmin={session.account}
                onHome={() => navigate(ROUTES.ADMIN.DASHBOARD)}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
                onOpenProfile={() => navigate(ROUTES.ADMIN.PROFILE)}
              />
            }
          />

          <Route
            path="lab-parameters"
            element={
              <LabParameterManagementPage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="medicines/*"
            element={
              <MedicineManagementPage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="hospital-information"
            element={
              <HospitalInformationPage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="record-archive"
            element={
              <RecordArchivePage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />

          <Route
            path="audit"
            element={
              <AuditLogPage
                currentAdmin={session.account}
                onLogout={onLogout}
                onChangePassword={onChangePassword}
              />
            }
          />
        </Route>
      </Route>

      {/* CASHIER */}
      <Route
        element={<ProtectRoute session={session} requiredRole="CASHIER" />}
      >
        <Route
          path="/cashier"
          element={
            <DashboardLayout
              currentUser={session.account}
              onLogout={onLogout}
              onChangePassword={onChangePassword}
              onOpenProfile={() => navigate(ROUTES.CASHIER.PROFILE)}
            />
          }
        >
          <Route index element={<CashierOverviewPage />} />

          <Route path="payments" element={<PaymentManagementPage />} />

          <Route path="payments/:id" element={<PaymentDetailPage />} />

          <Route path="payment-history" element={<PaymentHistoryPage />} />
          <Route
            path="schedules"
            element={
              <ScheduleManagementPage
                currentUser={session.account}
                readOnly={true}
              />
            }
          />
          <Route
            path="profile"
            element={
              <OwnProfilePage
                accountApi={account}
                onBack={() => navigate(ROUTES.CASHIER.OVERVIEW)}
                onChangePassword={onChangePassword}
              />
            }
          />
        </Route>
      </Route>

      {/* RECEPTIONIST */}
      <Route
        element={<ProtectRoute session={session} requiredRole="RECEPTIONIST" />}
      >
        <Route
          path="/receptionist"
          element={
            <DashboardLayout
              currentUser={session.account}
              onLogout={onLogout}
              onChangePassword={onChangePassword}
              onOpenProfile={() => navigate(ROUTES.RECEPTIONIST.PROFILE)}
            />
          }
        >
          {/* Lễ tân không có trang tổng quan: vào thẳng Quản lý bệnh nhân */}
          <Route index element={<Navigate to="patients" replace />} />

          {/* Quản lý bệnh nhân */}
          <Route path="patients" element={<ReceptionistPatientsPage />} />

          <Route
            path="patients/new"
            element={<ReceptionistCreatePatientPage />}
          />

          <Route
            path="patients/:id"
            element={<ReceptionistPatientDetailPage />}
          />

          <Route
            path="patients/:id/edit"
            element={<ReceptionistUpdatePatientPage />}
          />

          <Route
            path="patients/:id/register"
            element={<ReceptionistVisitRegisterPage />}
          />

          {/* Lịch khám */}
          <Route
            path="appointments"
            element={<ReceptionistAppointmentsPage />}
          />

          {/* Tình trạng hàng đợi phòng khám (UC-42) */}
          <Route path="room-queue" element={<ReceptionistRoomQueuePage />} />
          <Route path="room-queue/:roomId" element={<ReceptionistRoomQueuePage />} />
          <Route
            path="schedules"
            element={
              <ScheduleManagementPage
                currentUser={session.account}
                readOnly={true}
                onHome={() => navigate(ROUTES.RECEPTIONIST.OVERVIEW)}
              />
            }
          />
          <Route
            path="profile"
            element={
              <OwnProfilePage
                accountApi={account}
                onBack={() => navigate(ROUTES.RECEPTIONIST.OVERVIEW)}
                showHomeLink
                onChangePassword={onChangePassword}
              />
            }
          />
        </Route>
      </Route>

      {/* DOCTOR */}
      <Route element={<ProtectRoute session={session} requiredRole="DOCTOR" />}>
        <Route
          path="/doctor"
          element={
            <DashboardLayout
              currentUser={session.account}
              onLogout={onLogout}
              onChangePassword={onChangePassword}
              onOpenProfile={() => navigate(ROUTES.DOCTOR.PROFILE)}
            />
          }
        >
          <Route index element={<Navigate to="appointments" replace />} />
          <Route path="queue" element={<DoctorWaitingListPage />} />
          <Route path="examinations" element={<Navigate to="../appointments" replace />} />
          <Route path="appointments" element={<DoctorWaitingListPage />} />
          <Route path="conclusion" element={<DoctorWaitingListPage initialTab="conclusion" />} />
          <Route path="postponed" element={<DoctorWaitingListPage initialTab="skipped" />} />
          <Route path="clinical-examination" element={<ClinicalExaminationPage />} />
          {/* One element for every tab, so switching tabs does not reload the page. */}
          <Route path="clinical-examination/:visitId/:section?" element={<ClinicalExaminationPage />} />
          <Route path="paraclinical-orders" element={<Navigate to="../appointments" replace />} />
          <Route path="room-transfers" element={<Navigate to="../appointments" replace />} />
          <Route
            path="skipped-patients"
            element={<DoctorWaitingListPage initialTab="skipped" />}
          />
          <Route path="medical-records" element={<MedicalRecordsPage />} />
          <Route path="medical-records/:id" element={<MedicalRecordDetailPage />} />
          <Route path="medical-records/visits/:visitId" element={<MedicalRecordDetailPage isVisitRoute />} />
          <Route path="prescriptions" element={<Navigate to="../appointments" replace />} />
          <Route path="follow-ups" element={<Navigate to="../appointments" replace />} />
          <Route path="examined-patients" element={<ExaminedPatientsPage />} />
          <Route
            path="schedules"
            element={
              <ScheduleManagementPage
                currentUser={session.account}
                readOnly={true}
              />
            }
          />
          <Route
            path="profile"
            element={
              <OwnProfilePage
                accountApi={account}
                onBack={() => navigate(ROUTES.DOCTOR.OVERVIEW)}
                onChangePassword={onChangePassword}
              />
            }
          />
        </Route>
      </Route>

      {/* TECHNICIAN */}
      <Route
        element={<ProtectRoute session={session} requiredRole="TECHNICIAN" />}
      >
        <Route
          path="/technician"
          element={
            <DashboardLayout
              currentUser={session.account}
              onLogout={onLogout}
              onChangePassword={onChangePassword}
              onOpenProfile={() => navigate(ROUTES.TECHNICIAN.PROFILE)}
            />
          }
        >
          <Route index element={<TechnicianDashboardPage key={session.account?.id} currentUser={session.account} />} />
          <Route path="dashboard" element={<TechnicianDashboardPage key={session.account?.id} currentUser={session.account} />} />
          <Route path="queue" element={<TechnicianQueuePage />} />
          <Route path="results" element={<ParaclinicalResultListPage />} />
          <Route path="results/:orderId" element={<ParaclinicalResultPage />} />
          <Route
            path="profile"
            element={
              <OwnProfilePage
                accountApi={account}
                onBack={() => navigate(ROUTES.TECHNICIAN.OVERVIEW)}
                onChangePassword={onChangePassword}
              />
            }
          />
          <Route
            path="schedules"
            element={
              <ScheduleManagementPage
                currentUser={session.account}
                readOnly={true}
              />
            }
          />
        </Route>
      </Route>

      {/* KẾT QUẢ THANH TOÁN PAYOS */}
      <Route path="/payment/result" element={<PaymentResultPage />} />
      <Route path="/payment/success" element={<PaymentResultPage />} />
      <Route path="/payment/cancel" element={<PaymentResultPage />} />

      <Route path="/404" element={<NotFound />} />

      {/* Các đường dẫn không tồn tại */}
      <Route path="*" element={<Navigate to="/404" replace />} />
    </Routes>
  );
}

export default AppRoutes;
