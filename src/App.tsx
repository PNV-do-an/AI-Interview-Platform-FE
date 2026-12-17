import React from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { usePublicSettings } from './hooks/usePublicSettings';
import ProtectedRoute from './views/components/ProtectedRoute';
import AppLayout from './views/layout/AppLayout';
import CandidateLayout from './views/layout/CandidateLayout';
import EmployerLayout from './views/layout/EmployerLayout';
import AdminLayout from './views/layout/AdminLayout';
import LoginPage from './views/pages/LoginPage';
import RegisterPage from './views/pages/RegisterPage';
import DashboardPage from './views/pages/DashboardPage';
import AdminUserManagementPage from './views/pages/AdminUserManagementPage';
import AdminAuditLogPage from './views/pages/AdminAuditLogPage';
import AdminCategoryPage from './views/pages/AdminCategoryPage';
import AdminCvTemplatePage from './views/pages/AdminCvTemplatePage';
import UnauthorizedPage from './views/pages/UnauthorizedPage';
import ForgotPasswordPage from './views/pages/ForgotPasswordPage';
import ResetPasswordPage from './views/pages/ResetPasswordPage';
import VerifyEmailPage from './views/pages/VerifyEmailPage';
import CheckEmailPage from './views/pages/CheckEmailPage';
import JobsPage from './views/pages/JobsPage';
import JobDetailPage from './views/pages/JobDetailPage';
import JobFormPage from './views/pages/JobFormPage';
import MyJobsPage from './views/pages/MyJobsPage';
// TẠM TẮT (24/11/2026, theo yêu cầu): tính năng đặt lịch phỏng vấn — giữ file, chỉ comment route/nav.
// import MySlotsPage from './views/pages/MySlotsPage';
// import InterviewCalendarPage from './views/pages/InterviewCalendarPage';
import MyApplicationsPage from './views/pages/MyApplicationsPage';
import CandidateProfilePage from './views/pages/CandidateProfilePage';
// import MyInterviewsPage from './views/pages/MyInterviewsPage';
import CandidateAccountPage from './views/pages/CandidateAccountPage';
import MockInterviewHistoryPage from './views/pages/MockInterviewHistoryPage';
import MockInterviewsPage from './views/pages/MockInterviewsPage';
import MockInterviewsPublicPage from './views/pages/MockInterviewsPublicPage';
import MockInterviewSessionPage from './views/pages/MockInterviewSessionPage';
import MockInterviewResultPage from './views/pages/MockInterviewResultPage';
import CvAnalyzerPage from './views/pages/CvAnalyzerPage';
// CvBuilderPage được render qua PublicCvBuilderPage (route public)
import CoverLettersPage from './views/pages/CoverLettersPage';
import StudyProgramsPage from './views/pages/StudyProgramsPage';
import StudyProgramDetailPage from './views/pages/StudyProgramDetailPage';
import PackagesPage from './views/pages/PackagesPage';
import PublicPricingPage from './views/pages/PublicPricingPage';
import MyOrdersPage from './views/pages/MyOrdersPage';
import PaymentResultPage from './views/pages/PaymentResultPage';
import PaymentsPage from './views/pages/PaymentsPage';
import AiCreditsPage from './views/pages/AiCreditsPage';
// TẠM TẮT (24/11/2026): luồng booking/mentor.
// import MyBookingsPage from './views/pages/MyBookingsPage';
// import MentorPricingPage from './views/pages/MentorPricingPage';
import WithdrawalsPage from './views/pages/WithdrawalsPage';
import AdminPaymentMetricsPage from './views/pages/AdminPaymentMetricsPage';
import AdminOrdersPage from './views/pages/AdminOrdersPage';
import AdminWithdrawalsPage from './views/pages/AdminWithdrawalsPage';
import AdminPositionsPage from './views/pages/AdminPositionsPage';
import PackageManagementPage from './views/pages/PackageManagementPage';
import EmployerReviewsPage from './views/pages/EmployerReviewsPage';
import BugReportsPage from './views/pages/BugReportsPage';
import AdminFeedbackPage from './views/pages/AdminFeedbackPage';
import LandingPage from './views/pages/LandingPage';
// TẠM TẮT (24/11/2026): trang marketing "Chuyên gia Mentor".
// import MentorsPage from './views/pages/MentorsPage';
import PublicJobBoardPage from './views/pages/PublicJobBoardPage';
import PublicCvBuilderPage from './views/pages/PublicCvBuilderPage';
import TwoFactorPage from './views/pages/TwoFactorPage';
import MagicLinkPage from './views/pages/MagicLinkPage';
import DeviceCheckPage from './views/pages/DeviceCheckPage';
import JobApprovalPage from './views/pages/JobApprovalPage';
import JobReviewDetailPage from './views/pages/JobReviewDetailPage';
import JobModerationHistoryPage from './views/pages/JobModerationHistoryPage';
import AdminDashboardPage from './views/pages/AdminDashboardPage';
import AdminUserDetailPage from './views/pages/AdminUserDetailPage';
import AdminSystemSettingsPage from './views/pages/AdminSystemSettingsPage';
import AdminAccountSettingsPage from './views/pages/AdminAccountSettingsPage';
import AdminStudyContentPage from './views/pages/AdminStudyContentPage';
import AdminAiPricingPage from './views/pages/AdminAiPricingPage';
import CandidateEvaluationPage from './views/pages/CandidateEvaluationPage';
import RubricStudioPage from './views/pages/RubricStudioPage';
import HiringAnalyticsPage from './views/pages/HiringAnalyticsPage';
import NotificationsPage from './views/pages/NotificationsPage';
import NotFoundPage from './views/pages/NotFoundPage';
import StaffProfilePage from './views/pages/StaffProfilePage';

/** Trang chủ: tiếp thị cho người chưa đăng nhập, vào thẳng workspace cho người đã đăng nhập. */
const HomeRoute: React.FC = () => {
  const { isAuthenticated } = useAuth();
  return isAuthenticated ? <Navigate to="/dashboard" replace /> : <LandingPage />;
};

/**
 * Ứng viên và nhà tuyển dụng dùng portal shell riêng; quản trị/nhân viên dùng workspace vận hành.
 * Route dùng chung nên không phải nhân đôi khai báo.
 */
const WorkspaceLayout: React.FC = () => {
  const { user } = useAuth();
  if (user?.role === 'ROLE_USER') return <CandidateLayout />;
  if (user?.role === 'ROLE_INTERVIEWER') return <EmployerLayout />;
  return <AppLayout />;
};

const App: React.FC = () => {
  usePublicSettings();
  return (
    <BrowserRouter>
      <AuthProvider>
        <Routes>
          {/* Public routes */}
          <Route path="/" element={<HomeRoute />} />
          <Route path="/login" element={<LoginPage />} />
          <Route path="/register" element={<RegisterPage />} />
          <Route path="/forgot-password" element={<ForgotPasswordPage />} />
          <Route path="/reset-password" element={<ResetPasswordPage />} />
          <Route path="/verify" element={<VerifyEmailPage />} />
          <Route path="/check-email" element={<CheckEmailPage />} />
          <Route path="/two-factor" element={<TwoFactorPage />} />
          <Route path="/magic-link" element={<MagicLinkPage />} />
          <Route path="/opportunities" element={<PublicJobBoardPage />} />
          <Route path="/cv-builder" element={<PublicCvBuilderPage />} />
          {/* Trang marketing công khai theo bộ mockup 2026-11-12 */}
          {/* TẠM TẮT (24/11/2026): /mentors — Chuyên gia Mentor */}
          {/* <Route path="/mentors" element={<MentorsPage />} /> */}
          <Route path="/pricing" element={<PublicPricingPage />} />
          <Route path="/ai-interview" element={<MockInterviewsPublicPage />} />

          {/* Protected routes — any authenticated user */}
          <Route element={<ProtectedRoute />}>
            <Route element={<WorkspaceLayout />}>
              <Route path="/dashboard" element={<DashboardPage />} />
              <Route path="/jobs" element={<JobsPage />} />
              <Route path="/jobs/:id" element={<JobDetailPage />} />
              <Route path="/notifications" element={<NotificationsPage />} />
              <Route path="/payments" element={<PaymentsPage />} />
              <Route path="/ai-credits" element={<AiCreditsPage />} />
              <Route path="/packages" element={<PackagesPage />} />
              {/* Ví nội bộ đã bỏ: người dùng mua gói trực tiếp qua payOS. */}
              <Route path="/wallet" element={<Navigate to="/packages" replace />} />
              {/* payOS redirect về sau khi thanh toán (BE verify rồi 302 tới đây). */}
              <Route path="/payment/payos/result" element={<PaymentResultPage />} />
              <Route path="/employers/:id/reviews" element={<EmployerReviewsPage />} />
              <Route path="/bug-reports" element={<BugReportsPage />} />

              {/* Staff self-service profile */}
              <Route element={<ProtectedRoute allowedRoles={['ROLE_STAFF']} />}>
                <Route path="/staff/profile" element={<StaffProfilePage />} />
              </Route>

              {/* Employer / mentor routes */}
              <Route element={<ProtectedRoute allowedRoles={['ROLE_INTERVIEWER', 'ROLE_ADMIN', 'ROLE_STAFF']} />}>
                <Route path="/jobs/new" element={<JobFormPage />} />
                <Route path="/jobs/:id/edit" element={<JobFormPage />} />
                <Route path="/my-jobs" element={<MyJobsPage />} />
                {/* TẠM TẮT (24/11/2026): đặt lịch phỏng vấn + booking/mentor */}
                {/* <Route path="/my-slots" element={<MySlotsPage />} /> */}
                {/* <Route path="/my-slots/calendar" element={<InterviewCalendarPage />} /> */}
                <Route path="/my-orders" element={<MyOrdersPage />} />
                {/* <Route path="/my-bookings" element={<MyBookingsPage />} /> */}
                {/* <Route path="/mentor-pricing" element={<MentorPricingPage />} /> */}
                <Route path="/withdrawals" element={<WithdrawalsPage />} />
              </Route>

              {/* Candidate routes */}
              <Route element={<ProtectedRoute allowedRoles={['ROLE_USER']} />}>
                <Route path="/my-applications" element={<MyApplicationsPage />} />
                {/* TẠM TẮT (24/11/2026): lịch phỏng vấn ứng viên */}
                {/* <Route path="/my-interviews" element={<MyInterviewsPage />} /> */}
                <Route path="/my-profile" element={<CandidateProfilePage />} />
                <Route path="/account" element={<CandidateAccountPage />} />
                <Route path="/mock-interviews" element={<MockInterviewsPage />} />
                {/* Route tĩnh xếp trên `:id` để "history" không bị màn session nuốt. */}
                <Route path="/mock-interviews/history" element={<MockInterviewHistoryPage />} />
                <Route path="/mock-interviews/:id" element={<MockInterviewSessionPage />} />
                <Route path="/mock-interviews/:id/result" element={<MockInterviewResultPage />} />
                <Route path="/cv-analyzer" element={<CvAnalyzerPage />} />
                {/* /cv-builder đã là route public (xem PublicCvBuilderPage) */}
                <Route path="/study" element={<StudyProgramsPage />} />
                <Route path="/study/:id" element={<StudyProgramDetailPage />} />
                <Route path="/cover-letters" element={<CoverLettersPage />} />
                <Route path="/device-check" element={<DeviceCheckPage />} />
              </Route>

              {/* Screens mockup chưa có backend: dựng tĩnh, chỉ route để soi UI, chưa gắn vào sidebar */}
              <Route element={<ProtectedRoute allowedRoles={['ROLE_INTERVIEWER', 'ROLE_ADMIN', 'ROLE_STAFF']} />}>
                <Route path="/candidates/:id/evaluation" element={<CandidateEvaluationPage />} />
              </Route>
              <Route element={<ProtectedRoute allowedRoles={['ROLE_ADMIN', 'ROLE_STAFF']} />}>
                {/* Rubric Studio + Hiring Analytics không có trong bộ mockup admin 2026-10-21:
                    giữ route, mở bằng link trong màn Cấu hình AI / Tổng quan chứ không có item sidebar. */}
                <Route path="/admin/analytics" element={<HiringAnalyticsPage />} />
              </Route>
            </Route>
          </Route>

          {/* Admin Console: shell riêng theo mockup Stitch (aside w-72 + header) cho mọi route /admin/*.
              Guard role khớp từng route với sidebar trong AdminLayout để không dẫn tới 403. */}
          <Route element={<ProtectedRoute />}>
            <Route element={<AdminLayout />}>
              <Route element={<ProtectedRoute allowedRoles={['ROLE_ADMIN', 'ROLE_STAFF']} />}>
                <Route path="/admin/job-approvals" element={<JobApprovalPage />} />
                <Route path="/admin/job-approvals/history" element={<JobModerationHistoryPage />} />
                <Route path="/admin/job-approvals/:id" element={<JobReviewDetailPage />} />
                <Route path="/admin/packages" element={<PackageManagementPage />} />
                <Route path="/admin/feedback" element={<AdminFeedbackPage />} />
                <Route path="/admin/withdrawals" element={<AdminWithdrawalsPage />} />
              </Route>

              <Route element={<ProtectedRoute allowedRoles={['ROLE_ADMIN']} />}>
                <Route path="/admin/dashboard" element={<AdminDashboardPage />} />
                <Route path="/admin/rubrics" element={<RubricStudioPage />} />
                <Route path="/admin/payment-metrics" element={<AdminPaymentMetricsPage />} />
            <Route path="/admin/orders" element={<AdminOrdersPage />} />
            <Route path="/admin/positions" element={<AdminPositionsPage />} />
                <Route path="/admin/users" element={<AdminUserManagementPage />} />
                <Route path="/admin/users/:id" element={<AdminUserDetailPage />} />
                <Route path="/admin/categories" element={<AdminCategoryPage />} />
                <Route path="/admin/study-content" element={<AdminStudyContentPage />} />
                <Route path="/admin/cv-templates" element={<AdminCvTemplatePage />} />
                <Route path="/admin/audit" element={<AdminAuditLogPage />} />
                <Route path="/admin/settings" element={<AdminSystemSettingsPage />} />
                <Route path="/admin/ai-pricing" element={<AdminAiPricingPage />} />
                <Route path="/admin/account" element={<AdminAccountSettingsPage />} />
              </Route>
            </Route>
          </Route>

          {/* Unauthorized */}
          <Route path="/unauthorized" element={<UnauthorizedPage />} />

          {/* Default: URL không khớp route nào -> trang 404 (SCR-31), không âm thầm đổi hướng */}
          <Route path="*" element={<NotFoundPage />} />
        </Routes>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
