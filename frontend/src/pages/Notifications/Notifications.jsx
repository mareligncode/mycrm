import React, { useState, useEffect, useCallback } from 'react';
import { Bell, Check, CheckCheck, Trash2, Inbox } from 'lucide-react';
import { notificationsApi } from '../../api/endpoints';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { EmptyState } from '../../components/common/EmptyState';

export const Notifications = () => {
  const { t, formatDateTime } = useLanguage();
  const toast = useToast();

  const [notifications, setNotifications] = useState([]);
  const [loading, setLoading] = useState(true);
  const [filter, setFilter] = useState('all'); // all | unread

  const fetchNotifications = useCallback(async () => {
    try {
      setLoading(true);
      const res = await notificationsApi.getAll();
      if (res.success) {
        setNotifications(res.data || []);
      }
    } catch (err) {
      toast.error(err.message || 'Failed to load notifications');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchNotifications();
  }, [fetchNotifications]);

  const handleMarkAsRead = async (id) => {
    try {
      await notificationsApi.markAsRead(id);
      setNotifications((prev) => prev.map((n) => (n._id === id ? { ...n, isRead: true } : n)));
    } catch (err) {
      toast.error(err.message || 'Failed to mark as read');
    }
  };

  const handleMarkAllAsRead = async () => {
    try {
      await notificationsApi.markAllAsRead();
      setNotifications((prev) => prev.map((n) => ({ ...n, isRead: true })));
      toast.success('All notifications marked as read');
    } catch (err) {
      toast.error(err.message || 'Failed to mark all as read');
    }
  };

  const handleDelete = async (id) => {
    try {
      await notificationsApi.delete(id);
      setNotifications((prev) => prev.filter((n) => n._id !== id));
    } catch (err) {
      toast.error(err.message || 'Failed to delete notification');
    }
  };

  const unreadCount = notifications.filter((n) => !n.isRead).length;
  const displayed = filter === 'unread' ? notifications.filter((n) => !n.isRead) : notifications;

  return (
    <div style={{ padding: '1.5rem', maxWidth: '960px', margin: '0 auto' }}>
      <div
        style={{
          display: 'flex',
          flexWrap: 'wrap',
          justifyContent: 'space-between',
          alignItems: 'center',
          gap: '1rem',
          marginBottom: '1.25rem',
        }}
      >
        <div>
          <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.5rem', fontWeight: 700, margin: 0 }}>
            {t('notifications')}
          </h1>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            {unreadCount} unread notification{unreadCount === 1 ? '' : 's'}
          </p>
        </div>

        <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center' }}>
          <button
            type="button"
            onClick={() => setFilter('all')}
            className={`crm-btn ${filter === 'all' ? 'crm-btn-primary' : 'crm-btn-secondary'}`}
          >
            All ({notifications.length})
          </button>
          <button
            type="button"
            onClick={() => setFilter('unread')}
            className={`crm-btn ${filter === 'unread' ? 'crm-btn-primary' : 'crm-btn-secondary'}`}
          >
            Unread ({unreadCount})
          </button>
          {unreadCount > 0 && (
            <button type="button" onClick={handleMarkAllAsRead} className="crm-btn crm-btn-secondary">
              <CheckCheck size={16} /> Mark all read
            </button>
          )}
        </div>
      </div>

      {loading ? (
        <div className="crm-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          {t('loading')}
        </div>
      ) : displayed.length === 0 ? (
        <EmptyState
          icon={Inbox}
          title={filter === 'unread' ? 'No unread notifications' : 'No notifications yet'}
          description="You will see updates here when invitations are accepted or clients and projects are updated."
        />
      ) : (
        <div className="crm-card" style={{ overflow: 'hidden' }}>
          {displayed.map((n, idx) => (
            <div
              key={n._id}
              style={{
                padding: '1rem 1.25rem',
                borderBottom: idx < displayed.length - 1 ? '1px solid var(--border-color)' : 'none',
                backgroundColor: n.isRead ? 'transparent' : 'var(--bg-muted)',
                display: 'flex',
                alignItems: 'flex-start',
                justifyContent: 'space-between',
                gap: '1rem',
              }}
            >
              <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'flex-start', minWidth: 0 }}>
                <div
                  style={{
                    width: '36px',
                    height: '36px',
                    borderRadius: '10px',
                    backgroundColor: n.isRead ? 'var(--bg-muted)' : 'var(--primary)',
                    color: n.isRead ? 'var(--text-muted)' : '#ffffff',
                    display: 'flex',
                    alignItems: 'center',
                    justifyContent: 'center',
                    flexShrink: 0,
                  }}
                >
                  <Bell size={17} />
                </div>
                <div style={{ minWidth: 0 }}>
                  <div style={{ fontWeight: n.isRead ? 600 : 700, fontSize: '0.94rem', color: 'var(--text-main)' }}>
                    {n.title}
                  </div>
                  <div style={{ fontSize: '0.84rem', color: 'var(--text-secondary)', marginTop: '0.2rem' }}>
                    {n.message}
                  </div>
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.35rem' }}>
                    {formatDateTime(n.createdAt)}
                  </div>
                </div>
              </div>

              <div style={{ display: 'flex', gap: '0.3rem', flexShrink: 0 }}>
                {!n.isRead && (
                  <button
                    type="button"
                    onClick={() => handleMarkAsRead(n._id)}
                    className="crm-btn crm-btn-ghost crm-btn-icon"
                    title="Mark as read"
                  >
                    <Check size={16} />
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => handleDelete(n._id)}
                  className="crm-btn crm-btn-ghost crm-btn-icon"
                  style={{ color: 'var(--danger)' }}
                  title="Delete"
                >
                  <Trash2 size={15} />
                </button>
              </div>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
