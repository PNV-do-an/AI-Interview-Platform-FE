import React, { useEffect, useState } from 'react';
import { Link, NavLink, useLocation } from 'react-router-dom';
import BrandLogo from '../components/BrandLogo';
import '../pages/spacecraft.css';

const NAV_ITEMS = [
  { to: '/', label: 'Trang chủ' },
  { to: '/ai-interview', label: 'Phỏng vấn AI' },
  { to: '/cv-builder', label: 'Tạo CV' },
  { to: '/opportunities', label: 'Việc làm' },
  { to: '/pricing', label: 'Bảng giá' },
];

const PublicShell: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [menuOpen, setMenuOpen] = useState(false);
  const location = useLocation();
  useEffect(() => { setMenuOpen(false); }, [location.pathname]);
  useEffect(() => {
    document.body.style.overflow = menuOpen ? 'hidden' : '';
    return () => { document.body.style.overflow = ''; };
  }, [menuOpen]);

  return <div className="public-shell mission-shell flex min-h-screen flex-col font-sans antialiased">
    <a href="#main-content" className="mission-skip">Bỏ qua điều hướng</a>
    <header className="mission-header">
      <div className="mission-header-inner mission-container">
        <Link to="/" className="mission-brand" aria-label="AI Interview — Trang chủ"><span className="mission-brand-mark"><BrandLogo markClass="h-7" nameClass="hidden" /></span><span>AI INTERVIEW<small>CAREER PLATFORM</small></span></Link>
        <nav className="mission-nav" aria-label="Điều hướng chính">{NAV_ITEMS.map((item) => <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => isActive ? 'active' : ''}>{item.label}</NavLink>)}</nav>
        <div className="mission-header-actions"><Link to="/login" className="mission-login">Đăng nhập</Link><Link to="/register" className="mission-header-cta">Bắt đầu ngay <span aria-hidden="true">↗</span></Link></div>
        <button className="mission-menu-button" type="button" onClick={() => setMenuOpen((open) => !open)} aria-label={menuOpen ? 'Đóng menu' : 'Mở menu'} aria-expanded={menuOpen} aria-controls="public-mobile-menu"><span className="material-symbols-outlined" aria-hidden="true">{menuOpen ? 'close' : 'menu'}</span></button>
      </div>
      {menuOpen && <div id="public-mobile-menu" className="mission-mobile-menu"><nav aria-label="Điều hướng điện thoại">{NAV_ITEMS.map((item) => <NavLink key={item.to} to={item.to} end={item.to === '/'} className={({ isActive }) => isActive ? 'active' : ''}>{item.label}</NavLink>)}<Link to="/login">Đăng nhập</Link><Link to="/register" className="mission-header-cta">Tạo tài khoản <span aria-hidden="true">↗</span></Link></nav></div>}
    </header>
    <main id="main-content" className="min-h-0 flex-1">{children}</main>
    <footer className="mission-footer"><div className="mission-container mission-footer-grid"><div><Link to="/" className="mission-brand"><span className="mission-brand-mark"><BrandLogo markClass="h-7" nameClass="hidden" /></span><span>AI INTERVIEW<small>CAREER PLATFORM</small></span></Link><p>Nền tảng đồng hành cùng bạn trên hành trình phát triển sự nghiệp.</p></div><div><h2>KHÁM PHÁ</h2><Link to="/ai-interview">Phỏng vấn AI</Link><Link to="/cv-builder">Tạo CV</Link><Link to="/opportunities">Cơ hội việc làm</Link></div><div><h2>TÀI KHOẢN</h2><Link to="/register">Tạo tài khoản</Link><Link to="/login">Đăng nhập</Link><Link to="/pricing">Gói dịch vụ</Link></div><div><h2>AI INTERVIEW</h2><p>Chuẩn bị hôm nay.<br />Vững vàng cho ngày mai.</p></div></div><div className="mission-container mission-footer-bottom"><span>© {new Date().getFullYear()} AI Interview Platform</span><span>THIẾT KẾ CHO HÀNH TRÌNH CỦA BẠN</span></div></footer>
  </div>;
};
export default PublicShell;
