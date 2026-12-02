import React from 'react';
import {
  BookOpen,
  Compass,
  Database,
  Download,
  ExternalLink,
  FlaskConical,
  HelpCircle,
  Home,
  Info,
  Network,
  Upload,
} from 'lucide-react';
import { PortalPage, RoleInfo } from '../api';

export const PORTAL_NAV_ITEMS: { id: PortalPage; label: string; icon: React.ReactNode }[] = [
  { id: 'home', label: 'Home', icon: <Home size={13} /> },
  { id: 'explorer', label: 'KG Explorer', icon: <Network size={13} /> },
  { id: 'analyze', label: 'Analyze', icon: <FlaskConical size={13} /> },
  { id: 'browse', label: 'Browse', icon: <Compass size={13} /> },
  { id: 'download', label: 'Download', icon: <Download size={13} /> },
  { id: 'contribute', label: 'Contribute', icon: <Upload size={13} /> },
  { id: 'faq', label: 'FAQ', icon: <HelpCircle size={13} /> },
  { id: 'about', label: 'About Us', icon: <Info size={13} /> },
];

interface Props {
  page: PortalPage;
  onNavigate: (page: PortalPage) => void;
  role: string;
  roles: RoleInfo[];
  onRoleChange: (role: string) => void;
}

export const PortalNavbar: React.FC<Props> = ({
  page,
  onNavigate,
  role,
  roles,
  onRoleChange,
}) => {
  return (
    <header className="portal-navbar">
      <div className="portal-navbar-inner">
        <button className="brand-btn" onClick={() => onNavigate('home')} title="PAGER-KG Home">
          <Database size={18} color="#137d8a" />
          <span className="brand-title">PAGER-KG</span>
          <span className="brand-badge">v2</span>
        </button>

        <nav className="portal-nav-links" aria-label="Main Navigation">
          {PORTAL_NAV_ITEMS.map((item) => (
            <button
              key={item.id}
              className={`portal-nav-link ${page === item.id ? 'active' : ''} ${item.id === 'explorer' ? 'highlight' : ''}`}
              onClick={() => onNavigate(item.id)}
            >
              {item.icon}
              <span>{item.label}</span>
            </button>
          ))}
        </nav>

        <div className="portal-nav-right">
          <select
            className="role-select"
            value={role}
            onChange={(e) => onRoleChange(e.target.value)}
            title="Switch Multi-Tenant Workspace Access Role"
          >
            {roles.map((r) => (
              <option key={r.id} value={r.id}>{r.label}</option>
            ))}
          </select>

          <a
            className="btn pager"
            href="https://discovery.informatics.uab.edu/PAGER/"
            target="_blank"
            rel="noreferrer"
            title="Open PAGER3 Repository"
          >
            <BookOpen size={12} /> PAGER3 <ExternalLink size={11} />
          </a>
        </div>
      </div>
    </header>
  );
};
