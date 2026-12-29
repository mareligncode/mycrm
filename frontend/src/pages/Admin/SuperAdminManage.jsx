import React, { useState, useEffect, useCallback } from 'react';
import {
  ShieldAlert,
  Users,
  Briefcase,
  Building2,
  Mail,
  Trash2,
  Search,
  ArrowLeft,
  RefreshCw,
  UserPlus,
  Edit,
} from 'lucide-react';
import { superAdminApi } from '../../api/endpoints';
import { useAuth } from '../../context/AuthContext';
import { useToast } from '../../context/ToastContext';
import { useLanguage } from '../../context/LanguageContext';
import { Avatar } from '../../components/common/Avatar';
import { RoleBadge, StatusBadge } from '../../components/common/Badge';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { Modal } from '../../components/common/Modal';

const INITIAL_USER_FORM = {
  firstName: '',
  lastName: '',
  email: '',
  password: '',
  phone: '',
  department: '',
  role: 'super_admin',
  status: 'active',
};

export const SuperAdminManage = ({ onExit }) => {
  const { user, logout } = useAuth();
  const { formatDateTime } = useLanguage();
  const toast = useToast();

  const [tab, setTab] = useState('users'); // users | projects | clients | invitations
  const [search, setSearch] = useState('');
  const [loading, setLoading] = useState(true);

  const [overview, setOverview] = useState({});
  const [users, setUsers] = useState([]);
  const [projects, setProjects] = useState([]);
  const [clients, setClients] = useState([]);
  const [invitations, setInvitations] = useState([]);
  const [confirmAction, setConfirmAction] = useState(null);
  const [isUserModalOpen, setIsUserModalOpen] = useState(false);
  const [editingUser, setEditingUser] = useState(null);
  const [userForm, setUserForm] = useState(INITIAL_USER_FORM);
  const [savingUser, setSavingUser] = useState(false);

  const loadAll = useCallback(async () => {
    try {
      setLoading(true);
      const [ovRes, uRes, pRes, cRes, iRes] = await Promise.all([
        superAdminApi.getOverview(),
        superAdminApi.getUsers(),
        superAdminApi.getProjects(),
        superAdminApi.getClients(),
        superAdminApi.getInvitations(),
      ]);
      if (ovRes.success) setOverview(ovRes.data || {});
      if (uRes.success) setUsers(uRes.data || []);
      if (pRes.success) setProjects(pRes.data || []);
      if (cRes.success) setClients(cRes.data || []);
      if (iRes.success) setInvitations(iRes.data || []);
    } catch (err) {
      toast.error(err.message || 'Failed to load super admin data');
    } finally {
      setLoading(false);
    }
  }, [toast]);

  useEffect(() => {
    loadAll();
  }, [loadAll]);

  const handleUpdateUser = async (userId, patch) => {
    try {
      const res = await superAdminApi.updateUser(userId, patch);
      if (res.success) {
        toast.success('User updated');
        setUsers((prev) => prev.map((u) => (u._id === userId ? res.data : u)));
      }
    } catch (err) {
      toast.error(err.message || 'Failed to update user');
    }
  };

  const openAddUserModal = () => {
    setEditingUser(null);
    setUserForm(INITIAL_USER_FORM);
    setIsUserModalOpen(true);
  };

  const openEditUserModal = (u) => {
    setEditingUser(u);
    setUserForm({
      firstName: u.firstName || '',
      lastName: u.lastName || '',
      email: u.email || '',
      password: '',
      phone: u.phone || '',
      department: u.department || '',
      role: u.role || 'member',
      status: u.status || 'active',
    });
    setIsUserModalOpen(true);
  };

  const handleSaveUserModal = async (e) => {
    e.preventDefault();
    setSavingUser(true);
    try {
      if (editingUser) {
        const payload = { ...userForm };
        if (!payload.password) delete payload.password;
        const res = await superAdminApi.updateUser(editingUser._id, payload);
        if (res.success) {
          toast.success('User updated');
          setIsUserModalOpen(false);
          loadAll();
        }
      } else {
        const res = await superAdminApi.createUser(userForm);
        if (res.success) {
          toast.success('User created');
          setIsUserModalOpen(false);
          loadAll();
        }
      }
    } catch (err) {
      toast.error(err.message || 'Failed to save user');
    } finally {
      setSavingUser(false);
    }
  };

  const executeConfirm = async () => {
    if (!confirmAction) return;
    try {
      if (confirmAction.type === 'deleteUser') {
        await superAdminApi.deleteUser(confirmAction.id);
        toast.success('User deleted');
      } else if (confirmAction.type === 'deleteProject') {
        await superAdminApi.deleteProject(confirmAction.id);
        toast.success('Project deleted');
      } else if (confirmAction.type === 'deleteClient') {
        await superAdminApi.deleteClient(confirmAction.id);
        toast.success('Client deleted');
      } else if (confirmAction.type === 'revokeInvitation') {
        await superAdminApi.revokeInvitation(confirmAction.id);
        toast.success('Invitation revoked');
      }
      setConfirmAction(null);
      loadAll();
    } catch (err) {
      toast.error(err.message || 'Action failed');
    }
  };

  const q = search.trim().toLowerCase();

  const filteredUsers = users.filter(
    (u) =>
      !q ||
      u.email?.toLowerCase().includes(q) ||
      `${u.firstName} ${u.lastName}`.toLowerCase().includes(q) ||
      u.role?.toLowerCase().includes(q)
  );

  const filteredProjects = projects.filter(
    (p) =>
      !q ||
      p.projectName?.toLowerCase().includes(q) ||
      p.projectCode?.toLowerCase().includes(q) ||
      p.createdBy?.email?.toLowerCase().includes(q)
  );

  const filteredClients = clients.filter(
    (c) =>
      !q ||
      c.clientName?.toLowerCase().includes(q) ||
      c.companyName?.toLowerCase().includes(q) ||
      c.email?.toLowerCase().includes(q) ||
      c.project?.projectName?.toLowerCase().includes(q)
  );

  const filteredInvitations = invitations.filter(
    (i) =>
      !q ||
      i.email?.toLowerCase().includes(q) ||
      i.invitedBy?.email?.toLowerCase().includes(q)
  );

  return (
    <div style={{ minHeight: '100vh', backgroundColor: 'var(--bg-app)', padding: '1.5rem' }}>
      <div style={{ maxWidth: '1440px', margin: '0 auto' }}>
        {/* Header */}
        <div
          className="crm-card"
          style={{
            padding: '1.25rem 1.5rem',
            marginBottom: '1.25rem',
            display: 'flex',
            flexWrap: 'wrap',
            alignItems: 'center',
            justifyContent: 'space-between',
            gap: '1rem',
          }}
        >
          <div style={{ display: 'flex', alignItems: 'center', gap: '0.85rem' }}>
            <div
              style={{
                width: '44px',
                height: '44px',
                borderRadius: '12px',
                background: 'var(--primary-gradient)',
                color: '#ffffff',
                display: 'flex',
                alignItems: 'center',
                justifyContent: 'center',
              }}
            >
              <ShieldAlert size={22} />
            </div>
            <div>
              <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', fontWeight: 700, margin: 0 }}>
                Super Admin Console
              </h1>
              <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
                Signed in as {user?.email} · Platform-wide control
              </p>
            </div>
          </div>

          <div style={{ display: 'flex', gap: '0.6rem', flexWrap: 'wrap' }}>
            <button type="button" onClick={openAddUserModal} className="crm-btn crm-btn-primary">
              <UserPlus size={15} /> Add User / Super Admin
            </button>
            <button type="button" onClick={loadAll} className="crm-btn crm-btn-secondary">
              <RefreshCw size={15} /> Refresh
            </button>
            <button type="button" onClick={onExit} className="crm-btn crm-btn-secondary">
              <ArrowLeft size={15} /> Workspace
            </button>
            <button type="button" onClick={logout} className="crm-btn crm-btn-secondary">
              Sign Out
            </button>
          </div>
        </div>

        {/* Overview KPIs */}
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fit, minmax(200px, 1fr))',
            gap: '1rem',
            marginBottom: '1.25rem',
          }}
        >
          {[
            { label: 'Total Users', value: overview.totalUsers ?? users.length, icon: Users },
            { label: 'Total Projects', value: overview.totalProjects ?? projects.length, icon: Briefcase },
            { label: 'Total Clients', value: overview.totalClients ?? clients.length, icon: Building2 },
            { label: 'Pending Invites', value: overview.pendingInvitations ?? 0, icon: Mail },
          ].map((stat) => {
            const Icon = stat.icon;
            return (
              <div key={stat.label} className="crm-card" style={{ padding: '1rem 1.2rem', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
                <div>
                  <div style={{ fontSize: '0.78rem', color: 'var(--text-muted)', fontWeight: 600 }}>{stat.label}</div>
                  <div style={{ fontSize: '1.6rem', fontWeight: 700, marginTop: '0.2rem' }}>{stat.value}</div>
                </div>
                <Icon size={22} color="var(--primary)" />
              </div>
            );
          })}
        </div>

        {/* Tabs & Search */}
        <div
          className="crm-card"
          style={{
            padding: '0.9rem 1rem',
            marginBottom: '1rem',
            display: 'flex',
            flexWrap: 'wrap',
            justifyContent: 'space-between',
            alignItems: 'center',
            gap: '0.75rem',
          }}
        >
          <div style={{ display: 'flex', gap: '0.5rem', flexWrap: 'wrap' }}>
            {[
              { id: 'users', label: `Users (${users.length})` },
              { id: 'projects', label: `Projects (${projects.length})` },
              { id: 'clients', label: `Clients (${clients.length})` },
              { id: 'invitations', label: `Invitations (${invitations.length})` },
            ].map((item) => (
              <button
                key={item.id}
                type="button"
                onClick={() => setTab(item.id)}
                className={`crm-btn ${tab === item.id ? 'crm-btn-primary' : 'crm-btn-secondary'}`}
              >
                {item.label}
              </button>
            ))}
          </div>

          <div style={{ position: 'relative', minWidth: '240px', flex: '0 1 320px' }}>
            <Search size={16} style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }} />
            <input
              type="text"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="Search across platform..."
              className="crm-input"
              style={{ paddingLeft: '2.2rem' }}
            />
          </div>
        </div>

        {/* Table Content */}
        <div className="crm-card" style={{ overflowX: 'auto' }}>
          {loading ? (
            <div style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>Loading platform data...</div>
          ) : tab === 'users' ? (
            <table className="crm-table">
              <thead>
                <tr>
                  <th>User</th>
                  <th>Email</th>
                  <th>Provider</th>
                  <th>Role</th>
                  <th>Status</th>
                  <th>Joined</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredUsers.map((u) => (
                  <tr key={u._id}>
                    <td>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <Avatar name={`${u.firstName} ${u.lastName}`} src={u.avatar} size="sm" />
                        <span style={{ fontWeight: 600 }}>{u.firstName} {u.lastName}</span>
                      </div>
                    </td>
                    <td>{u.email}</td>
                    <td><span style={{ fontSize: '0.78rem', textTransform: 'capitalize' }}>{u.authProvider || 'local'}</span></td>
                    <td>
                      <select
                        value={u.role}
                        disabled={u._id === user._id}
                        onChange={(e) => handleUpdateUser(u._id, { role: e.target.value })}
                        className="crm-input"
                        style={{ width: 'auto', fontSize: '0.8rem', padding: '0.25rem 0.5rem' }}
                      >
                        <option value="super_admin">super_admin</option>
                        <option value="admin">admin</option>
                        <option value="manager">manager</option>
                        <option value="sales">sales</option>
                        <option value="developer">developer</option>
                        <option value="member">member</option>
                      </select>
                    </td>
                    <td>
                      <select
                        value={u.status}
                        disabled={u._id === user._id}
                        onChange={(e) => handleUpdateUser(u._id, { status: e.target.value })}
                        className="crm-input"
                        style={{ width: 'auto', fontSize: '0.8rem', padding: '0.25rem 0.5rem' }}
                      >
                        <option value="active">active</option>
                        <option value="inactive">inactive</option>
                        <option value="suspended">suspended</option>
                      </select>
                    </td>
                    <td style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>{formatDateTime(u.createdAt)}</td>
                    <td style={{ textAlign: 'right' }}>
                      <div style={{ display: 'inline-flex', gap: '0.25rem' }}>
                        <button
                          type="button"
                          onClick={() => openEditUserModal(u)}
                          className="crm-btn crm-btn-ghost crm-btn-icon"
                          title="Edit user"
                        >
                          <Edit size={15} />
                        </button>
                        {u._id !== user._id && (
                          <button
                            type="button"
                            onClick={() => setConfirmAction({ type: 'deleteUser', id: u._id, title: 'Delete User', message: `Delete user ${u.email}?` })}
                            className="crm-btn crm-btn-ghost crm-btn-icon"
                            style={{ color: 'var(--danger)' }}
                            title="Delete user"
                          >
                            <Trash2 size={15} />
                          </button>
                        )}
                      </div>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : tab === 'projects' ? (
            <table className="crm-table">
              <thead>
                <tr>
                  <th>Project</th>
                  <th>Owner</th>
                  <th>Clients</th>
                  <th>Stages / Fields</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredProjects.map((p) => (
                  <tr key={p._id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{p.projectName}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{p.projectCode}</div>
                    </td>
                    <td>{p.createdBy ? `${p.createdBy.firstName} ${p.createdBy.lastName} (${p.createdBy.email})` : '—'}</td>
                    <td>{p.clients?.length || 0}</td>
                    <td>{p.clientStages?.length || 0} stages · {p.customFields?.length || 0} fields</td>
                    <td><StatusBadge status={p.status} /></td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'deleteProject', id: p._id, title: 'Delete Project', message: `Delete project "${p.projectName}"?` })}
                        className="crm-btn crm-btn-ghost crm-btn-icon"
                        style={{ color: 'var(--danger)' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : tab === 'clients' ? (
            <table className="crm-table">
              <thead>
                <tr>
                  <th>Client</th>
                  <th>Project</th>
                  <th>Stage</th>
                  <th>Owner</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredClients.map((c) => (
                  <tr key={c._id}>
                    <td>
                      <div style={{ fontWeight: 600 }}>{c.clientName}</div>
                      <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{c.email || c.companyName || '—'}</div>
                    </td>
                    <td>{c.project ? `${c.project.projectName} (${c.project.projectCode})` : '—'}</td>
                    <td>{c.stage || c.status}</td>
                    <td>{c.createdBy ? c.createdBy.email : '—'}</td>
                    <td style={{ textAlign: 'right' }}>
                      <button
                        type="button"
                        onClick={() => setConfirmAction({ type: 'deleteClient', id: c._id, title: 'Delete Client', message: `Delete client "${c.clientName}"?` })}
                        className="crm-btn crm-btn-ghost crm-btn-icon"
                        style={{ color: 'var(--danger)' }}
                      >
                        <Trash2 size={15} />
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="crm-table">
              <thead>
                <tr>
                  <th>Email</th>
                  <th>Role</th>
                  <th>Invited By</th>
                  <th>Status</th>
                  <th style={{ textAlign: 'right' }}>Actions</th>
                </tr>
              </thead>
              <tbody>
                {filteredInvitations.map((inv) => (
                  <tr key={inv._id}>
                    <td style={{ fontWeight: 600 }}>{inv.email}</td>
                    <td><RoleBadge role={inv.role} /></td>
                    <td>{inv.invitedBy ? inv.invitedBy.email : '—'}</td>
                    <td><StatusBadge status={inv.status} /></td>
                    <td style={{ textAlign: 'right' }}>
                      {inv.status === 'pending' && (
                        <button
                          type="button"
                          onClick={() => setConfirmAction({ type: 'revokeInvitation', id: inv._id, title: 'Revoke Invitation', message: `Revoke invitation for ${inv.email}?` })}
                          className="crm-btn crm-btn-ghost crm-btn-icon"
                          style={{ color: 'var(--danger)' }}
                        >
                          <Trash2 size={15} />
                        </button>
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </div>

      <Modal
        isOpen={isUserModalOpen}
        onClose={() => setIsUserModalOpen(false)}
        title={editingUser ? `Edit User · ${editingUser.email}` : 'Add User / Super Admin'}
      >
        <form onSubmit={handleSaveUserModal} style={{ display: 'flex', flexDirection: 'column', gap: '0.9rem' }}>
          <div className="crm-form-grid">
            <div>
              <label className="crm-label">First Name *</label>
              <input
                type="text"
                required
                value={userForm.firstName}
                onChange={(e) => setUserForm({ ...userForm, firstName: e.target.value })}
                className="crm-input"
              />
            </div>
            <div>
              <label className="crm-label">Last Name *</label>
              <input
                type="text"
                required
                value={userForm.lastName}
                onChange={(e) => setUserForm({ ...userForm, lastName: e.target.value })}
                className="crm-input"
              />
            </div>
          </div>

          <div>
            <label className="crm-label">Email *</label>
            <input
              type="email"
              required
              value={userForm.email}
              onChange={(e) => setUserForm({ ...userForm, email: e.target.value })}
              className="crm-input"
            />
          </div>

          <div>
            <label className="crm-label">
              {editingUser ? 'New Password (leave blank to keep current)' : 'Password *'}
            </label>
            <input
              type="password"
              required={!editingUser}
              minLength={6}
              value={userForm.password}
              onChange={(e) => setUserForm({ ...userForm, password: e.target.value })}
              placeholder={editingUser ? 'Optional (min 6 chars)' : 'Minimum 6 characters'}
              className="crm-input"
            />
          </div>

          <div className="crm-form-grid">
            <div>
              <label className="crm-label">Phone</label>
              <input
                type="text"
                value={userForm.phone}
                onChange={(e) => setUserForm({ ...userForm, phone: e.target.value })}
                className="crm-input"
              />
            </div>
            <div>
              <label className="crm-label">Department</label>
              <input
                type="text"
                value={userForm.department}
                onChange={(e) => setUserForm({ ...userForm, department: e.target.value })}
                className="crm-input"
              />
            </div>
          </div>

          <div className="crm-form-grid">
            <div>
              <label className="crm-label">Role</label>
              <select
                value={userForm.role}
                disabled={editingUser?._id === user._id}
                onChange={(e) => setUserForm({ ...userForm, role: e.target.value })}
                className="crm-input"
              >
                <option value="super_admin">super_admin</option>
                <option value="admin">admin</option>
                <option value="manager">manager</option>
                <option value="sales">sales</option>
                <option value="developer">developer</option>
                <option value="member">member</option>
              </select>
            </div>
            <div>
              <label className="crm-label">Status</label>
              <select
                value={userForm.status}
                disabled={editingUser?._id === user._id}
                onChange={(e) => setUserForm({ ...userForm, status: e.target.value })}
                className="crm-input"
              >
                <option value="active">active</option>
                <option value="inactive">inactive</option>
                <option value="suspended">suspended</option>
              </select>
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.35rem' }}>
            <button type="button" onClick={() => setIsUserModalOpen(false)} className="crm-btn crm-btn-secondary">
              Cancel
            </button>
            <button type="submit" disabled={savingUser} className="crm-btn crm-btn-primary">
              {savingUser ? 'Saving...' : editingUser ? 'Save Changes' : 'Create User'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(confirmAction)}
        onClose={() => setConfirmAction(null)}
        onConfirm={executeConfirm}
        title={confirmAction?.title || 'Confirm'}
        message={confirmAction?.message || 'Are you sure?'}
      />
    </div>
  );
};
