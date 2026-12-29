import React, { useState, useEffect, useCallback } from 'react';
import { UserPlus, Copy, Check, Mail, Trash2, Users } from 'lucide-react';
import { invitationsApi, projectsApi, usersApi } from '../../api/endpoints';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { RoleBadge, StatusBadge } from '../../components/common/Badge';
import { Avatar } from '../../components/common/Avatar';
import { EmptyState } from '../../components/common/EmptyState';

export const Invitations = () => {
  const { t, formatDateTime } = useLanguage();
  const toast = useToast();

  const [invitations, setInvitations] = useState([]);
  const [projects, setProjects] = useState([]);
  const [users, setUsers] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('invitations'); // invitations | members

  const [isInviteOpen, setIsInviteOpen] = useState(false);
  const [email, setEmail] = useState('');
  const [role, setRole] = useState('member');
  const [projectId, setProjectId] = useState('');
  const [sending, setSending] = useState(false);
  const [createdLink, setCreatedLink] = useState('');
  const [createdEmail, setCreatedEmail] = useState('');
  const [emailSentStatus, setEmailSentStatus] = useState(false);
  const [copied, setCopied] = useState(false);
  const [revokeId, setRevokeId] = useState(null);

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [invRes, projRes, usersRes] = await Promise.all([
        invitationsApi.getAll({ limit: 50 }),
        projectsApi.getAll({ limit: 100 }),
        usersApi.getAll().catch(() => ({ success: false, data: [] })),
      ]);
      if (invRes.success) setInvitations(invRes.data || []);
      if (projRes.success) setProjects(projRes.data || []);
      if (usersRes.success) setUsers(usersRes.data || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load invitations');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    fetchData();
  }, [fetchData]);

  const handleSendInvite = async (e) => {
    e.preventDefault();
    setSending(true);
    try {
      const payload = { email: email.trim(), role };
      if (projectId) payload.project = projectId;
      const res = await invitationsApi.create(payload);
      if (res.success && res.data) {
        const token = res.data.invitationToken || '';
        const targetEmail = res.data.email || email.trim();
        const link = token
          ? `${window.location.origin}/?token=${token}&email=${encodeURIComponent(targetEmail)}`
          : '';
        setCreatedLink(link);
        setCreatedEmail(targetEmail);
        setEmailSentStatus(Boolean(res.data.emailSent));
        toast.success(res.data.emailSent ? 'Invitation emailed & link generated' : 'Random invite link generated');
        setEmail('');
        fetchData();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to send invitation');
    } finally {
      setSending(false);
    }
  };

  const handleCopyLink = () => {
    if (!createdLink) return;
    navigator.clipboard.writeText(createdLink);
    setCopied(true);
    toast.success('Invite link copied');
    setTimeout(() => setCopied(false), 2000);
  };

  const confirmRevoke = async () => {
    if (!revokeId) return;
    try {
      await invitationsApi.revoke(revokeId);
      toast.success('Invitation revoked');
      setRevokeId(null);
      fetchData();
    } catch (err) {
      toast.error(err.message || 'Failed to revoke invitation');
    }
  };

  return (
    <div style={{ padding: '1.5rem', maxWidth: '1200px', margin: '0 auto' }}>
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
            {t('invitations')}
          </h1>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Invite teammates to your CRM workspace or directly into a specific project.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setCreatedLink('');
            setEmail('');
            setProjectId('');
            setIsInviteOpen(true);
          }}
          className="crm-btn crm-btn-primary"
        >
          <UserPlus size={17} />
          <span>Send Invitation</span>
        </button>
      </div>

      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem' }}>
        <button
          type="button"
          onClick={() => setActiveTab('invitations')}
          className={`crm-btn ${activeTab === 'invitations' ? 'crm-btn-primary' : 'crm-btn-secondary'}`}
        >
          <Mail size={16} /> Invitations ({invitations.length})
        </button>
        <button
          type="button"
          onClick={() => setActiveTab('members')}
          className={`crm-btn ${activeTab === 'members' ? 'crm-btn-primary' : 'crm-btn-secondary'}`}
        >
          <Users size={16} /> Workspace Members ({users.length})
        </button>
      </div>

      {loading ? (
        <div className="crm-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
          {t('loading')}
        </div>
      ) : activeTab === 'invitations' ? (
        invitations.length === 0 ? (
          <EmptyState
            icon={Mail}
            title="No invitations sent yet"
            description="Invite colleagues by email and optionally assign them to a project."
            action={
              <button type="button" onClick={() => setIsInviteOpen(true)} className="crm-btn crm-btn-primary">
                <UserPlus size={16} /> Send Invitation
              </button>
            }
          />
        ) : (
          <div className="crm-card" style={{ overflowX: 'auto' }}>
            <table className="crm-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Project</th>
                  <th>Status</th>
                  <th>Expires</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {invitations.map((inv) => (
                  <tr key={inv._id}>
                    <td style={{ fontWeight: 600 }}>{inv.email}</td>
                    <td>
                      <RoleBadge role={inv.role} />
                    </td>
                    <td>
                      {inv.project ? `${inv.project.projectName} (${inv.project.projectCode})` : 'Workspace'}
                    </td>
                    <td>
                      <StatusBadge status={inv.status} />
                    </td>
                    <td style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                      {formatDateTime(inv.expiresAt)}
                    </td>
                    <td style={{ textAlign: 'right' }}>
                      {inv.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => setRevokeId(inv._id)}
                          className="crm-btn crm-btn-ghost crm-btn-icon"
                          style={{ color: 'var(--danger)' }}
                          title="Revoke invitation"
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )
      ) : (
        <div className="crm-card" style={{ overflowX: 'auto' }}>
          <table className="crm-table">
            <thead>
              <tr>
                <th>Member</th>
                <th>Email</th>
                <th>Role</th>
                <th>Status</th>
              </tr>
            </thead>
            <tbody>
              {users.map((u) => (
                <tr key={u._id}>
                  <td>
                    <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                      <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatar} size="sm" />
                      <span style={{ fontWeight: 600 }}>
                        {u.firstName} {u.lastName}
                      </span>
                    </div>
                  </td>
                  <td>{u.email}</td>
                  <td>
                    <RoleBadge role={u.role} />
                  </td>
                  <td>
                    <StatusBadge status={u.status} />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      <Modal
        isOpen={isInviteOpen}
        onClose={() => setIsInviteOpen(false)}
        title="Send Team Invitation"
      >
        <form onSubmit={handleSendInvite} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div>
            <label className="crm-label">Email Address *</label>
            <input
              type="email"
              required
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="colleague@company.com"
              className="crm-input"
            />
          </div>

          <div className="crm-form-grid">
            <div>
              <label className="crm-label">Role</label>
              <select value={role} onChange={(e) => setRole(e.target.value)} className="crm-input">
                <option value="member">Member</option>
                <option value="sales">Sales</option>
                <option value="developer">Developer</option>
                <option value="manager">Manager</option>
                <option value="admin">Admin</option>
              </select>
            </div>
            <div>
              <label className="crm-label">Assign to Project (Optional)</label>
              <select value={projectId} onChange={(e) => setProjectId(e.target.value)} className="crm-input">
                <option value="">Workspace only</option>
                {projects.map((p) => (
                  <option key={p._id} value={p._id}>
                    {p.projectName} ({p.projectCode})
                  </option>
                ))}
              </select>
            </div>
          </div>

          {createdLink && (
            <div
              style={{
                padding: '0.85rem',
                borderRadius: '10px',
                backgroundColor: 'var(--bg-muted)',
                border: '1px solid var(--border-color)',
                display: 'flex',
                flexDirection: 'column',
                gap: '0.6rem',
              }}
            >
              <div style={{ fontSize: '0.8rem', fontWeight: 600, color: emailSentStatus ? 'var(--success-text)' : 'var(--text-main)' }}>
                {emailSentStatus
                  ? `Email sent to ${createdEmail}. You can also copy the random invite link:`
                  : `Random invite link generated for ${createdEmail}:`}
              </div>
              <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                <input
                  type="text"
                  readOnly
                  value={createdLink}
                  className="crm-input"
                  style={{ fontSize: '0.8rem', flex: 1 }}
                />
                <button type="button" onClick={handleCopyLink} className="crm-btn crm-btn-secondary">
                  {copied ? <Check size={15} /> : <Copy size={15} />}
                  <span>{copied ? 'Copied' : 'Copy'}</span>
                </button>
              </div>
              <a
                href={`mailto:${encodeURIComponent(createdEmail)}?subject=${encodeURIComponent(
                  'Invitation to join CRM Workspace'
                )}&body=${encodeURIComponent(
                  `Hello,\n\nYou have been invited to join our CRM workspace. Click the link below to accept your invitation and set up your account:\n\n${createdLink}\n`
                )}`}
                className="crm-btn crm-btn-secondary"
                style={{ justifyContent: 'center', textDecoration: 'none' }}
              >
                <Mail size={15} /> Send via Email App
              </a>
            </div>
          )}

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.25rem' }}>
            <button type="button" onClick={() => setIsInviteOpen(false)} className="crm-btn crm-btn-secondary">
              {t('close')}
            </button>
            <button type="submit" disabled={sending} className="crm-btn crm-btn-primary">
              <UserPlus size={16} />
              <span>{sending ? 'Sending...' : 'Create Invitation'}</span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(revokeId)}
        onClose={() => setRevokeId(null)}
        onConfirm={confirmRevoke}
        title="Revoke Invitation"
        message="Are you sure you want to revoke this pending invitation?"
      />
    </div>
  );
};
