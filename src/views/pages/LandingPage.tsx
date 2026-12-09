import React from 'react';
import { Link } from 'react-router-dom';
import PublicShell from '../layout/PublicShell';
import './spacecraft.css';

const services = [
  { icon: 'graphic_eq', code: 'INTERVIEW MODULE', title: 'Luyện phỏng vấn với AI', description: 'Thực hành theo vị trí ứng tuyển và nhận phản hồi để hoàn thiện cách trả lời.', to: '/ai-interview', action: 'Khám phá phỏng vấn AI' },
  { icon: 'description', code: 'PROFILE MODULE', title: 'Xây dựng hồ sơ nổi bật', description: 'Tạo CV chuyên nghiệp, trình bày rõ năng lực và kinh nghiệm của bạn.', to: '/cv-builder', action: 'Tạo CV của bạn' },
  { icon: 'travel_explore', code: 'CAREER MODULE', title: 'Khám phá cơ hội phù hợp', description: 'Tìm kiếm công việc và tiến gần hơn đến mục tiêu nghề nghiệp tiếp theo.', to: '/opportunities', action: 'Tìm cơ hội việc làm' },
];

function SolarSystem() {
  return (
    <div className="mission-solar-system" aria-hidden="true">
      <img className="mission-earth" src="/images/cartoon-earth.png" alt="" />
      <div className="mission-orbit mission-orbit-one"><span className="mission-planet mission-planet-one" /></div>
      <div className="mission-orbit mission-orbit-two"><span className="mission-planet mission-planet-two" /></div>
      <div className="mission-orbit mission-orbit-three"><span className="mission-planet mission-planet-three" /></div>
      <span className="mission-spark mission-spark-one">✦</span>
      <span className="mission-spark mission-spark-two">✦</span>
      <span className="mission-spark mission-spark-three">✦</span>
      <span className="mission-spark mission-spark-four">✦</span>
      <span className="mission-spark mission-spark-five">✦</span>
      <span className="mission-spark mission-spark-six">✦</span>
      <span className="mission-solar-label">VŨ TRỤ CƠ HỘI<br /><strong>ĐANG CHỜ BẠN!</strong></span>
    </div>
  );
}

function LandingHero() {
  return (
    <section className="mission-hero">
      <div className="mission-hero-content mission-container">
        <div className="mission-eyebrow"><span className="mission-status-dot" /> NỀN TẢNG PHÁT TRIỂN SỰ NGHIỆP CÙNG AI</div>
        <h1>Chuẩn bị vững vàng.<br /><span>Chinh phục cơ hội.</span></h1>
        <p>Luyện phỏng vấn cùng AI, hoàn thiện hồ sơ và khám phá cơ hội nghề nghiệp trong một không gian được thiết kế cho hành trình của bạn.</p>
        <div className="mission-actions">
          <Link className="mission-button mission-button-primary" to="/register">Bắt đầu ngay <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span></Link>
          <Link className="mission-button mission-button-outline" to="/ai-interview"><span className="material-symbols-outlined" aria-hidden="true">play_circle</span> Khám phá phỏng vấn AI</Link>
        </div>
        <div className="mission-hero-note"><span className="material-symbols-outlined" aria-hidden="true">verified_user</span> TỰ TIN HƠN TRONG MỖI CUỘC PHỎNG VẤN</div>
      </div>
      <SolarSystem />
      <div className="mission-hero-bottom mission-container" aria-hidden="true"><span>AI INTERVIEW / CAREER PLATFORM</span><span>ĐỊNH HƯỚNG TƯƠNG LAI CỦA BẠN <span className="material-symbols-outlined">south</span></span></div>
    </section>
  );
}

function Services() {
  return (
    <section className="mission-section mission-container" id="cong-cu">
      <div className="mission-section-heading"><div><p className="mission-kicker"><span /> HỆ SINH THÁI AI INTERVIEW</p><h2>Mọi công cụ cho<br />hành trình sự nghiệp.</h2></div><p>Từ bước chuẩn bị đầu tiên đến cơ hội tiếp theo, chúng tôi đồng hành cùng bạn trên từng chặng đường.</p></div>
      <div className="mission-services">{services.map((service) => <article className="mission-service" key={service.code}><div className="mission-service-top"><span className="mission-service-icon material-symbols-outlined" aria-hidden="true">{service.icon}</span><span>{service.code}</span></div><h3>{service.title}</h3><p>{service.description}</p><Link to={service.to}>{service.action}<span className="material-symbols-outlined" aria-hidden="true">arrow_outward</span></Link></article>)}</div>
    </section>
  );
}

function Journey() {
  const steps = [
    { number: '01', title: 'Xác định mục tiêu', copy: 'Chọn vị trí và định hướng phù hợp với kế hoạch nghề nghiệp của bạn.' },
    { number: '02', title: 'Thực hành và hoàn thiện', copy: 'Luyện tập với AI, xem phản hồi và cải thiện hồ sơ qua từng bước.' },
    { number: '03', title: 'Sẵn sàng nắm bắt cơ hội', copy: 'Tự tin ứng tuyển và thể hiện năng lực trong những cuộc phỏng vấn thực tế.' },
  ];
  return <section className="mission-journey"><div className="mission-container"><div className="mission-section-heading"><div><p className="mission-kicker"><span /> HÀNH TRÌNH CỦA BẠN</p><h2>Từng bước tiến gần<br />đến mục tiêu.</h2></div><p>Một quy trình rõ ràng giúp bạn chủ động chuẩn bị và phát triển sự nghiệp.</p></div><div className="mission-steps">{steps.map((step) => <div className="mission-step" key={step.number}><span>{step.number} /</span><h3>{step.title}</h3><p>{step.copy}</p></div>)}</div></div></section>;
}

function FinalCall() {
  return <section className="mission-container mission-final-wrap"><div className="mission-final"><div><p className="mission-kicker"><span /> SẴN SÀNG CHO BƯỚC TIẾP THEO?</p><h2>Tương lai bắt đầu<br />từ sự chuẩn bị hôm nay.</h2><p>Hãy bắt đầu hành trình phát triển sự nghiệp với AI Interview.</p></div><Link to="/register" className="mission-button mission-button-primary">Tạo tài khoản <span className="material-symbols-outlined" aria-hidden="true">arrow_forward</span></Link></div></section>;
}

const LandingPage: React.FC = () => <PublicShell><div className="mission-home"><LandingHero /><Services /><Journey /><FinalCall /></div></PublicShell>;
export default LandingPage;
