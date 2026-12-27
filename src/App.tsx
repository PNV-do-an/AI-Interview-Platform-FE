import React, { Suspense, lazy, useEffect } from 'react';
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom';
import { AuthProvider, useAuth } from './context/AuthContext';
import { usePublicSettings } from './hooks/usePublicSettings';
import ProtectedRoute from './views/components/ProtectedRoute';
import LoginPage from './views/pages/LoginPage';
const AppLayout = lazy(() => import('./views/layout/AppLayout'));
const CandidateLayout = lazy(() => import('./views/layout/CandidateLayout'));
const EmployerLayout = lazy(() => import('./views/layout/EmployerLayout'));
const AdminLayout = lazy(() => import('./views/layout/AdminLayout'));
const RegisterPage = lazy(() => import('./views/pages/RegisterPage'));
const DashboardPage = lazy(() => import('./views/pages/DashboardPage'));
const AdminUserManagementPage = lazy(() => import('./views/pages/AdminUserManagementPage'));
const AdminAuditLogPage = lazy(() => import('./views/pages/AdminAuditLogPage'));
const AdminCategoryPage = lazy(() => import('./views/pages/AdminCategoryPage'));
const AdminCvTemplatePage = lazy(() => import('./views/pages/AdminCvTemplatePage'));
const UnauthorizedPage = lazy(() => import('./views/pages/UnauthorizedPage'));
const ForgotPasswordPage = lazy(() => import('./views/pages/ForgotPasswordPage'));
const ResetPasswordPage = lazy(() => import('./views/pages/ResetPasswordPage'));
const VerifyEmailPage = lazy(() => import('./views/pages/VerifyEmailPage'));
const CheckEmailPage = lazy(() => import('./views/pages/CheckEmailPage'));
const JobsPage = lazy(() => import('./views/pages/JobsPage'));
const JobDetailPage = lazy(() => import('./views/pages/JobDetailPage'));
const JobFormPage = lazy(() => import('./views/pages/JobFormPage'));
const MyJobsPage = lazy(() => import('./views/pages/MyJobsPage'));
// TẠM TẮT (24/11/2026, theo yêu cầu): tính năng đặt lịch phỏng vấn — giữ file, chỉ comment route/nav.
// import MySlotsPage from './views/pages/MySlotsPage';
// import InterviewCalendarPage from './views/pages/InterviewCalendarPage';
const MyApplicationsPage = lazy(() => import('./views/pages/MyApplicationsPage'));
const CandidateProfilePage = lazy(() => import('./views/pages/CandidateProfilePage'));
// import MyInterviewsPage from './views/pages/MyInterviewsPage';
const CandidateAccountPage = lazy(() => import('./views/pages/CandidateAccountPage'));
const MockInterviewHistoryPage = lazy(() => import('./views/pages/MockInterviewHistoryPage'));
const MockInterviewsPage = lazy(() => import('./views/pages/MockInterviewsPage'));
const MockInterviewsPublicPage = lazy(() => import('./views/pages/MockInterviewsPublicPage'));
const MockInterviewSessionPage = lazy(() => import('./views/pages/MockInterviewSessionPage'));
const MockInterviewResultPage = lazy(() => import('./views/pages/MockInterviewResultPage'));
const CvAnalyzerPage = lazy(() => import('./views/pages/CvAnalyzerPage'));
// CvBuilderPage được render qua PublicCvBuilderPage (route public)
const CoverLettersPage = lazy(() => import('./views/pages/CoverLettersPage'));
const StudyProgramsPage = lazy(() => import('./views/pages/StudyProgramsPage'));
const StudyProgramDetailPage = lazy(() => import('./views/pages/StudyProgramDetailPage'));
const PackagesPage = lazy(() => import('./views/pages/PackagesPage'));
const PublicPricingPage = lazy(() => import('./views/pages/PublicPricingPage'));
const MyOrdersPage = lazy(() => import('./views/pages/MyOrdersPage'));
const PaymentResultPage = lazy(() => import('./views/pages/PaymentResultPage'));
const PaymentsPage = lazy(() => import('./views/pages/PaymentsPage'));
const AiCreditsPage = lazy(() => import('./views/pages/AiCreditsPage'));
// TẠM TẮT (24/11/2026): luồng booking/mentor.
// import MyBookingsPage from './views/pages/MyBookingsPage';
// import MentorPricingPage from './views/pages/MentorPricingPage';
const WithdrawalsPage = lazy(() => import('./views/pages/WithdrawalsPage'));
const AdminPaymentMetricsPage = lazy(() => import('./views/pages/AdminPaymentMetricsPage'));
const AdminOrdersPage = lazy(() => import('./views/pages/AdminOrdersPage'));
const AdminWithdrawalsPage = lazy(() => import('./views/pages/AdminWithdrawalsPage'));
const AdminPositionsPage = lazy(() => import('./views/pages/AdminPositionsPage'));
const PackageManagementPage = lazy(() => import('./views/pages/PackageManagementPage'));
const EmployerReviewsPage = lazy(() => import('./views/pages/EmployerReviewsPage'));
const BugReportsPage = lazy(() => import('./views/pages/BugReportsPage'));
const AdminFeedbackPage = lazy(() => import('./views/pages/AdminFeedbackPage'));
const LandingPage = lazy(() => import('./views/pages/LandingPage'));
// TẠM TẮT (24/11/2026): trang marketing "Chuyên gia Mentor".
// import MentorsPage from './views/pages/MentorsPage';
const PublicJobBoardPage = lazy(() => import('./views/pages/PublicJobBoardPage'));
const PublicCvBuilderPage = lazy(() => import('./views/pages/PublicCvBuilderPage'));
const TwoFactorPage = lazy(() => import('./views/pages/TwoFactorPage'));
const MagicLinkPage = lazy(() => import('./views/pages/MagicLinkPage'));
const DeviceCheckPage = lazy(() => import('./views/pages/DeviceCheckPage'));
const JobApprovalPage = lazy(() => import('./views/pages/JobApprovalPage'));
const JobReviewDetailPage = lazy(() => import('./views/pages/JobReviewDetailPage'));
const JobModerationHistoryPage = lazy(() => import('./views/pages/JobModerationHistoryPage'));
const AdminDashboardPage = lazy(() => import('./views/pages/AdminDashboardPage'));
const AdminUserDetailPage = lazy(() => import('./views/pages/AdminUserDetailPage'));
const AdminSystemSettingsPage = lazy(() => import('./views/pages/AdminSystemSettingsPage'));
const AdminAccountSettingsPage = lazy(() => import('./views/pages/AdminAccountSettingsPage'));
const AdminStudyContentPage = lazy(() => import('./views/pages/AdminStudyContentPage'));
const AdminAiPricingPage = lazy(() => import('./views/pages/AdminAiPricingPage'));
const CandidateEvaluationPage = lazy(() => import('./views/pages/CandidateEvaluationPage'));
const RubricStudioPage = lazy(() => import('./views/pages/RubricStudioPage'));
const HiringAnalyticsPage = lazy(() => import('./views/pages/HiringAnalyticsPage'));
const NotificationsPage = lazy(() => import('./views/pages/NotificationsPage'));
const NotFoundPage = lazy(() => import('./views/pages/NotFoundPage'));
const StaffProfilePage = lazy(() => import('./views/pages/StaffProfilePage'));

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
  const { settings } = usePublicSettings();
  useEffect(() => {
    const icon = document.querySelector<HTMLLinkElement>('link[rel="icon"]');
    if (!icon) return;
    const fallback = icon.dataset.defaultHref || icon.getAttribute('href') || '/favicon.png';
    icon.dataset.defaultHref = fallback;
    icon.href = settings.logoUrl || fallback;
    icon.type = settings.logoUrl?.startsWith('data:image/svg+xml') ? 'image/svg+xml'
      : settings.logoUrl?.startsWith('data:image/jpeg') ? 'image/jpeg'
        : settings.logoUrl?.startsWith('data:image/webp') ? 'image/webp' : 'image/png';
  }, [settings.logoUrl]);
  return (
    <BrowserRouter>
      <AuthProvider>
        <Suspense fallback={<div role="status" className="p-6 text-slate-600">Đang tải trang...</div>}>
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
        </Suspense>
      </AuthProvider>
    </BrowserRouter>
  );
};

export default App;
