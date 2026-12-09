import React from 'react';
import { Outlet } from 'react-router-dom';
import PortalShell, { PortalNavItem } from './PortalShell';

/**
 * Khu vực ứng viên: dùng chrome công khai giống trang chủ (header trong + footer tối),
 * không còn sidebar kiểu admin. Các trang con tự render nội dung trong max-w-7xl.
 */

export const CANDIDATE_NAV_ITEMS: PortalNavItem[] = [
  { to: '/dashboard', label: 'Tổng quan', end: true },
  { to: '/jobs', label: 'Tìm việc làm' },
  { to: '/my-applications', label: 'Đơn ứng tuyển' },
  { to: '/my-interviews', label: 'Lịch phỏng vấn' },
  { to: '/mock-interviews', label: 'Luyện AI' },
  { to: '/study', label: 'Ôn tập' },
  { to: '/cv-builder', label: 'Tạo CV' },
  { to: '/payments', label: 'Thanh toán' },
];

export const CANDIDATE_QUICK_LINKS = [
  { label: 'Tạo CV', to: '/cv-builder' },
  { label: 'Hồ sơ & CV', to: '/my-profile' },
  { label: 'Gói dịch vụ & nâng cấp', to: '/packages' },
  { label: 'AI Credit', to: '/ai-credits' },
  { label: 'Thư xin việc', to: '/cover-letters' },
  { label: 'Lộ trình ôn tập', to: '/study' },
  { label: 'Trợ giúp & hỗ trợ', to: '/bug-reports' },
];

export const CANDIDATE_FOOTER_GROUPS = [
  {
    title: 'Ứng viên',
    links: [
      { label: 'Tìm việc làm', to: '/jobs' },
      { label: 'Đơn ứng tuyển', to: '/my-applications' },
      { label: 'Lịch phỏng vấn', to: '/my-interviews' },
      { label: 'Luyện phỏng vấn AI', to: '/mock-interviews' },
    ],
  },
  {
    title: 'Công cụ',
    links: [
      { label: 'Tạo CV', to: '/cv-builder' },
      { label: 'Phân tích CV', to: '/cv-analyzer' },
      { label: 'Hồ sơ & CV', to: '/my-profile' },
      { label: 'Lộ trình ôn tập', to: '/study' },
      { label: 'AI Credit', to: '/ai-credits' },
      { label: 'Kiểm tra thiết bị', to: '/device-check' },
    ],
  },
  {
    title: 'Hỗ trợ',
    links: [
      { label: 'Trung tâm trợ giúp', to: '/bug-reports' },
      { label: 'Thông báo', to: '/notifications' },
      { label: 'Cài đặt tài khoản', to: '/account' },
    ],
  },
];

const CandidateLayout: React.FC = () => (
  <PortalShell
    navItems={CANDIDATE_NAV_ITEMS}
    roleLabel="Ứng viên"
    homeTo="/dashboard"
    accountTo="/account"
    quickLinks={CANDIDATE_QUICK_LINKS}
    footerGroups={CANDIDATE_FOOTER_GROUPS}
  >
    <Outlet />
  </PortalShell>
);

export default CandidateLayout;
