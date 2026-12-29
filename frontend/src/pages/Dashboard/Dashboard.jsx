import React, { useState, useEffect, useCallback } from 'react';
import {
  Briefcase,
  Users,
  Bell,
  Mail,
  Plus,
  ArrowRight,
  Sliders,
  Activity as ActivityIcon,
} from 'lucide-react';
import { dashboardApi } from '../../api/endpoints';
import { useLanguage } from '../../context/LanguageContext';
import { useAuth } from '../../context/AuthContext';
import { StatusBadge } from '../../components/common/Badge';
import { Avatar } from '../../components/common/Avatar';

export const Dashboard = ({ setActivePage, onOpenNewProject, onSelectProject }) => {
  const { t, formatDateTime } = useLanguage();
  const { user } = useAuth();
  const [stats, setStats] = useState(null);
  const [loading, setLoading] = useState(true);

  const fetchStats = useCallback(async () => {
    try {
      setLoading(true);
      const res = await dashboardApi.getStats();
      if (res.success && res.data) {
        setStats(res.data);
      }
    } catch {
      // fail silently
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    fetchStats();
  }, [fetchStats]);

  const summary = stats?.summary || {};
  const recentProjects = stats?.recentProjects || [];
  const recentActivities = stats?.recentActivities || [];

  const statCards = [
    {
      label: t('projects'),
      value: summary.totalProjects ?? 0,
      icon: Briefcase,
      color: '#4f46e5',
      onClick: () => setActivePage('projects'),
    },
    {
      label: 'Total Clients',
      value: summary.totalClients ?? 0,
      icon: Users,
      color: '#0ea5e9',
      onClick: () => setActivePage('projects'),
    },
    {
      label: 'Pending Invitations',
      value: summary.pendingInvitations ?? 0,
      icon: Mail,
      color: '#10b981',
      onClick: () => setActivePage('invitations'),
    },
    {
      label: 'Unread Notifications',
      value: summary.unreadNotifications ?? 0,
      icon: Bell,
      color: '#f59e0b',
      onClick: () => setActivePage('notifications'),
    },
  ];

  return (
    <div style={{ padding: '1.5rem', maxWidth: '1400px', margin: '0 auto' }}>
      {/* Welcome Banner */}
      <div
        className="crm-card"
        style={{
          padding: '1.5rem',
          marginBottom: '1.25rem',
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
        }}
      >
        <div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.45rem', fontWeight: 700, margin: 0 }}>
            Welcome back, {user?.firstName || 'User'}
          </h1>
          <p style={{ margin: '0.3rem 0 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Manage your projects, custom client pipelines, invitations, and notifications from one place.
          </p>
        </div>
        <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button type="button" onClick={() => setActivePage('invitations')} className="crm-btn crm-btn-secondary">
            <Mail size={16} /> Invite Team
          </button>
          <button type="button" onClick={onOpenNewProject} className="crm-btn crm-btn-primary">
            <Plus size={16} /> New Project
          </button>
        </div>
      </div>

      {/* KPI Cards */}
      <div
        style={{
          display: 'grid',
          gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        {statCards.map((card) => {
          const Icon = card.icon;
          return (
            <div
              key={card.label}
              onClick={card.onClick}
              className="crm-card"
              style={{
                padding: '1.15rem 1.25rem',
                cursor: 'pointer',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'space-between',
              }}
            >
              <div>
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', fontWeight: 600 }}>
                  {card.label}
                </div>
                <div style={{ fontSize: '1.75rem', fontWeight: 700, marginTop: '0.25rem', color: 'var(--text-main)' }}>
                  {loading ? '—' : card.value}
                </div>
              </div>
              <div
                style={{
                  width: '44px',
                  height: '44px',
                  borderRadius: '12px',
                  backgroundColor: `${card.color}18`,
                  color: card.color,
                  display: 'flex',
                  alignItems: 'center',
                  justifyContent: 'center',
                }}
              >
                <Icon size={21} />
              </div>
            </div>
          );
        })}
      </div>

      {/* Recent Projects & Activity */}
      <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(340px, 1fr))', gap: '1.25rem' }}>
        <div className="crm-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Recent Projects</h2>
            <button
              type="button"
              onClick={() => setActivePage('projects')}
              style={{ background: 'none', border: 'none', color: 'var(--primary)', fontWeight: 600, fontSize: '0.82rem', cursor: 'pointer' }}
            >
              View all →
            </button>
          </div>

          {recentProjects.length === 0 ? (
            <div style={{ padding: '1.5rem 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
              No projects yet. Create a project to start adding clients and custom stages.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {recentProjects.map((p) => (
                <div
                  key={p._id}
                  onClick={() => onSelectProject?.(p._id)}
                  style={{
                    padding: '0.8rem 0.9rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    cursor: 'pointer',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'space-between',
                    gap: '0.75rem',
                  }}
                >
                  <div style={{ minWidth: 0 }}>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                      <strong style={{ fontSize: '0.92rem' }}>{p.projectName}</strong>
                      <span style={{ fontSize: '0.7rem', color: 'var(--text-muted)' }}>{p.projectCode}</span>
                    </div>
                    <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)', marginTop: '0.2rem', display: 'flex', gap: '0.65rem' }}>
                      <span>{p.clients?.length || 0} clients</span>
                      <span style={{ display: 'inline-flex', alignItems: 'center', gap: '0.25rem' }}>
                        <Sliders size={11} /> {p.clientStages?.length || 0} stages · {p.customFields?.length || 0} fields
                      </span>
                    </div>
                  </div>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                    <StatusBadge status={p.status} />
                    <ArrowRight size={15} color="var(--text-muted)" />
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="crm-card" style={{ padding: '1.25rem' }}>
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', marginBottom: '1rem' }}>
            <ActivityIcon size={18} color="var(--primary)" />
            <h2 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Recent Activity</h2>
          </div>

          {recentActivities.length === 0 ? (
            <div style={{ padding: '1.5rem 0', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.86rem' }}>
              No recent activity yet.
            </div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
              {recentActivities.slice(0, 6).map((act) => (
                <div key={act._id} style={{ display: 'flex', gap: '0.7rem', alignItems: 'flex-start' }}>
                  <Avatar
                    name={`${act.performedBy?.firstName || ''} ${act.performedBy?.lastName || ''}`}
                    src={act.performedBy?.avatar}
                    size="sm"
                  />
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontSize: '0.84rem', color: 'var(--text-main)' }}>{act.description}</div>
                    <div style={{ fontSize: '0.74rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                      {formatDateTime(act.createdAt)}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
