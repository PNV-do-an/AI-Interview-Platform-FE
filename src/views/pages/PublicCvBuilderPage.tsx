import React from 'react';
import { useAuth } from '../../context/AuthContext';
import PortalShell from '../layout/PortalShell';
import {
  CANDIDATE_FOOTER_GROUPS,
  CANDIDATE_NAV_ITEMS,
  CANDIDATE_QUICK_LINKS,
} from '../layout/CandidateLayout';
import PublicShell from '../layout/PublicShell';
import CvBuilderPage from './CvBuilderPage';

const PublicCvBuilderPage: React.FC = () => {
  const { user } = useAuth();
  const content = <CvBuilderPage />;

  // Keep the builder public, but use the same candidate portal header after
  // login so entering this page does not switch navigation systems.
  if (user?.role === 'ROLE_USER') {
    return (
      <PortalShell
        navItems={CANDIDATE_NAV_ITEMS}
        roleLabel="Ứng viên"
        homeTo="/dashboard"
        accountTo="/account"
        quickLinks={CANDIDATE_QUICK_LINKS}
        footerGroups={CANDIDATE_FOOTER_GROUPS}
      >
        {content}
      </PortalShell>
    );
  }

  return <PublicShell>{content}</PublicShell>;
};

export default PublicCvBuilderPage;
