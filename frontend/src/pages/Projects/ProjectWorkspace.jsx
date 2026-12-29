import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  ArrowLeft,
  Plus,
  Search,
  LayoutGrid,
  List,
  Sliders,
  Users,
  Edit,
  Trash2,
  ArrowUp,
  ArrowDown,
  Save,
  Check,
  Mail,
  Phone,
  Building2,
  Eye,
  UserPlus,
  CalendarCheck,
  Clock,
  GitBranch,
  Link2,
  Copy,
  ChevronRight,
  ChevronDown,
  ArrowRight,
} from 'lucide-react';
import { projectsApi, clientsApi, usersApi, invitationsApi } from '../../api/endpoints';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { Modal } from '../../components/common/Modal';
import { Drawer } from '../../components/common/Drawer';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { EmptyState } from '../../components/common/EmptyState';
import { Avatar } from '../../components/common/Avatar';
import { StatusBadge, PriorityBadge } from '../../components/common/Badge';

const DATA_TYPE_OPTIONS = [
  { value: 'text', label: 'Text' },
  { value: 'textarea', label: 'Long Text' },
  { value: 'number', label: 'Number' },
  { value: 'currency', label: 'Currency' },
  { value: 'email', label: 'Email' },
  { value: 'phone', label: 'Phone' },
  { value: 'date', label: 'Date' },
  { value: 'select', label: 'Dropdown Select' },
  { value: 'boolean', label: 'Yes / No (Boolean)' },
  { value: 'url', label: 'URL / Link' },
];

const STAGE_COLORS = [
  '#6366f1',
  '#0ea5e9',
  '#10b981',
  '#f59e0b',
  '#ef4444',
  '#8b5cf6',
  '#ec4899',
  '#14b8a6',
];

const slugify = (val, prefix = 'item', idx = 0) => {
  const cleaned = String(val || '')
    .trim()
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, '_')
    .replace(/^_+|_+$/g, '');
  return cleaned || `${prefix}_${idx + 1}`;
};

const emptyClientForm = (stages = [], customFields = []) => {
  const customValues = {};
  customFields.forEach((f) => {
    if (f.dataType === 'boolean') customValues[f.key] = false;
    else customValues[f.key] = f.defaultValue ?? '';
  });
  return {
    clientName: '',
    companyName: '',
    email: '',
    phone: '',
    stage: stages[0]?.key || 'lead',
    estimatedValue: '',
    notes: '',
    customValues,
  };
};

export const ProjectWorkspace = ({ project: initialProject, onBack, onProjectUpdated }) => {
  const { t, formatCurrency, formatDate } = useLanguage();
  const toast = useToast();

  const [project, setProject] = useState(initialProject);
  const [clients, setClients] = useState([]);
  const [loading, setLoading] = useState(true);
  const [activeTab, setActiveTab] = useState('clients'); // clients | schema | team
  const [viewMode, setViewMode] = useState('tree'); // tree | kanban | table
  const [search, setSearch] = useState('');
  const [stageFilter, setStageFilter] = useState('');
  const [expandedStages, setExpandedStages] = useState({});
  const [expandedClients, setExpandedClients] = useState({});

  // Client modals & drawer
  const [isClientModalOpen, setIsClientModalOpen] = useState(false);
  const [editingClient, setEditingClient] = useState(null);
  const [clientForm, setClientForm] = useState(() =>
    emptyClientForm(initialProject.clientStages, initialProject.customFields)
  );
  const [savingClient, setSavingClient] = useState(false);
  const [detailClient, setDetailClient] = useState(null);
  const [deleteClientId, setDeleteClientId] = useState(null);

  // Stage-by-stage follow-up log & reminder modal
  const [followUpClient, setFollowUpClient] = useState(null);
  const [followUpLogs, setFollowUpLogs] = useState([]);
  const [loadingLogs, setLoadingLogs] = useState(false);
  const [savingFollowUp, setSavingFollowUp] = useState(false);
  const [followUpForm, setFollowUpForm] = useState({
    type: 'call',
    outcome: 'connected_interested',
    outcomeNotes: '',
    moveToStage: '',
    nextActionTitle: '',
    nextActionStage: '',
    nextFollowUpAt: '',
    sendReminder: true,
  });

  // Schema builder state
  const [stagesDraft, setStagesDraft] = useState(initialProject.clientStages || []);
  const [fieldsDraft, setFieldsDraft] = useState(
    (initialProject.customFields || []).map((f) => ({
      ...f,
      optionsText: Array.isArray(f.options) ? f.options.join(', ') : '',
    }))
  );
  const [savingSchema, setSavingSchema] = useState(false);

  // Team & invite state
  const [usersList, setUsersList] = useState([]);
  const [memberToAdd, setMemberToAdd] = useState('');
  const [inviteMethod, setInviteMethod] = useState('email'); // email | link
  const [inviteEmail, setInviteEmail] = useState('');
  const [inviteRole, setInviteRole] = useState('member');
  const [inviteMaxUses, setInviteMaxUses] = useState('');
  const [inviting, setInviting] = useState(false);
  const [projectInvites, setProjectInvites] = useState([]);
  const [loadingInvites, setLoadingInvites] = useState(false);
  const [generatedInvite, setGeneratedInvite] = useState(null);
  const [copiedInvite, setCopiedInvite] = useState(false);

  const onProjectUpdatedRef = useRef(onProjectUpdated);
  onProjectUpdatedRef.current = onProjectUpdated;
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const loadWorkspace = useCallback(async () => {
    try {
      setLoading(true);
      const [projRes, clientsRes] = await Promise.all([
        projectsApi.getById(initialProject._id),
        projectsApi.getClients(initialProject._id),
      ]);
      if (projRes.success && projRes.data) {
        setProject(projRes.data);
        setStagesDraft(projRes.data.clientStages || []);
        setFieldsDraft(
          (projRes.data.customFields || []).map((f) => ({
            ...f,
            optionsText: Array.isArray(f.options) ? f.options.join(', ') : '',
          }))
        );
        onProjectUpdatedRef.current?.(projRes.data);
      }
      if (clientsRes.success) {
        setClients(clientsRes.data || []);
      }
    } catch (err) {
      toastRef.current.error(err.message || 'Failed to load project workspace');
    } finally {
      setLoading(false);
    }
  }, [initialProject._id]);

  useEffect(() => {
    loadWorkspace();
  }, [loadWorkspace]);

  const loadProjectInvites = useCallback(async () => {
    try {
      setLoadingInvites(true);
      const res = await invitationsApi.getAll({ project: initialProject._id, limit: 50 });
      if (res.success) setProjectInvites(res.data || []);
    } catch {
      // ignore
    } finally {
      setLoadingInvites(false);
    }
  }, [initialProject._id]);

  useEffect(() => {
    if (activeTab === 'team') {
      if (usersList.length === 0) {
        usersApi
          .getAll()
          .then((res) => {
            if (res.success) setUsersList(res.data || []);
          })
          .catch(() => {});
      }
      loadProjectInvites();
    }
  }, [activeTab, usersList.length, loadProjectInvites]);

  const stages = project?.clientStages || [];
  const customFields = project?.customFields || [];

  const getStageMeta = (key) =>
    stages.find((s) => s.key === key) || { key, label: key, color: '#6366f1' };

  const getClientHistory = (client) => {
    const history = Array.isArray(client?.stageHistory) ? client.stageHistory : [];
    if (history.length > 0) return history;
    return [
      {
        stage: client.stage || stages[0]?.key || 'lead',
        label: getStageMeta(client.stage || stages[0]?.key || 'lead').label,
        fromStage: null,
        enteredAt: client.createdAt,
        note: 'Initial stage',
      },
    ];
  };

  const getVisitedStageKeys = (client) => {
    const keys = new Set();
    getClientHistory(client).forEach((entry) => {
      if (entry.stage) keys.add(entry.stage);
    });
    if (client.stage) keys.add(client.stage);
    return keys;
  };

  const getNextStageEntry = (client, stageKey) => {
    const history = getClientHistory(client);
    const idx = history.findIndex((h) => h.stage === stageKey);
    if (idx >= 0 && idx + 1 < history.length) {
      return history[idx + 1];
    }
    return null;
  };

  const filteredClients = clients.filter((c) => {
    if (stageFilter && !getVisitedStageKeys(c).has(stageFilter)) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      const matchCore =
        c.clientName?.toLowerCase().includes(q) ||
        c.companyName?.toLowerCase().includes(q) ||
        c.email?.toLowerCase().includes(q) ||
        c.phone?.toLowerCase().includes(q);
      const matchCustom = Object.values(c.customValues || {}).some((v) =>
        String(v ?? '').toLowerCase().includes(q)
      );
      return matchCore || matchCustom;
    }
    return true;
  });

  const openFollowUpModal = async (client) => {
    setFollowUpClient(client);
    const currentIdx = stages.findIndex((s) => s.key === client.stage);
    const suggestedNextStage =
      currentIdx >= 0 && currentIdx + 1 < stages.length
        ? stages[currentIdx + 1].key
        : client.stage || stages[0]?.key || '';

    setFollowUpForm({
      type: 'call',
      outcome: 'connected_interested',
      outcomeNotes: '',
      moveToStage: client.stage || stages[0]?.key || '',
      nextActionTitle: '',
      nextActionStage: suggestedNextStage,
      nextFollowUpAt: '',
      sendReminder: true,
    });
    setFollowUpLogs([]);
    setLoadingLogs(true);
    try {
      const res = await projectsApi.getClientFollowUps(project._id, client._id);
      if (res.success) setFollowUpLogs(res.data || []);
    } catch {
      // ignore
    } finally {
      setLoadingLogs(false);
    }
  };

  const handleSubmitFollowUp = async (e) => {
    e.preventDefault();
    if (!followUpClient) return;
    setSavingFollowUp(true);
    try {
      const payload = {
        type: followUpForm.type,
        outcome: followUpForm.outcome,
        outcomeNotes: followUpForm.outcomeNotes,
        moveToStage: followUpForm.moveToStage || undefined,
        nextActionTitle: followUpForm.nextActionTitle || undefined,
        nextActionStage: followUpForm.nextActionStage || undefined,
        nextFollowUpAt: followUpForm.nextFollowUpAt || undefined,
        reminderAt:
          followUpForm.sendReminder && followUpForm.nextFollowUpAt
            ? followUpForm.nextFollowUpAt
            : undefined,
      };
      const res = await projectsApi.logClientFollowUp(project._id, followUpClient._id, payload);
      if (res.success) {
        toast.success(
          followUpForm.nextFollowUpAt
            ? 'Follow-up logged & next reminder scheduled'
            : 'Follow-up & stage result logged'
        );
        setFollowUpClient(null);
        loadWorkspace();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to log follow-up');
    } finally {
      setSavingFollowUp(false);
    }
  };

  const openAddClient = (defaultStageKey) => {
    setEditingClient(null);
    const initial = emptyClientForm(stages, customFields);
    if (defaultStageKey) initial.stage = defaultStageKey;
    setClientForm(initial);
    setIsClientModalOpen(true);
  };

  const openEditClient = (client) => {
    setEditingClient(client);
    const customValues = {};
    customFields.forEach((f) => {
      const val = client.customValues?.[f.key];
      if (f.dataType === 'boolean') customValues[f.key] = Boolean(val);
      else customValues[f.key] = val ?? '';
    });
    setClientForm({
      clientName: client.clientName || '',
      companyName: client.companyName || '',
      email: client.email || '',
      phone: client.phone || '',
      stage: client.stage || stages[0]?.key || 'lead',
      estimatedValue: client.estimatedValue ?? '',
      notes: client.notes || '',
      customValues,
    });
    setIsClientModalOpen(true);
  };

  const handleSaveClient = async (e) => {
    e.preventDefault();
    setSavingClient(true);
    try {
      const payload = {
        ...clientForm,
        estimatedValue: clientForm.estimatedValue ? Number(clientForm.estimatedValue) : 0,
      };
      if (editingClient) {
        const res = await clientsApi.update(editingClient._id, payload);
        if (res.success) {
          toast.success('Client updated');
          setIsClientModalOpen(false);
          loadWorkspace();
        }
      } else {
        const res = await projectsApi.createClient(project._id, payload);
        if (res.success) {
          toast.success('Client added to project');
          setIsClientModalOpen(false);
          loadWorkspace();
        }
      }
    } catch (err) {
      toast.error(err.message || 'Failed to save client');
    } finally {
      setSavingClient(false);
    }
  };

  const handleMoveStage = async (clientId, newStage) => {
    try {
      const targetStage = getStageMeta(newStage);
      setClients((prev) =>
        prev.map((c) => {
          if (c._id !== clientId) return c;
          const prevHistory = getClientHistory(c);
          if (c.stage === newStage) return c;
          return {
            ...c,
            stage: newStage,
            stageHistory: [
              ...prevHistory,
              {
                stage: newStage,
                label: targetStage.label,
                fromStage: c.stage,
                enteredAt: new Date().toISOString(),
                note: '',
              },
            ],
          };
        })
      );
      const res = await projectsApi.updateClientStage(project._id, clientId, newStage);
      if (res.success && res.data) {
        setClients((prev) => prev.map((c) => (c._id === clientId ? res.data : c)));
      }
      toast.success(`Moved to ${targetStage.label} (kept in previous phase tree)`);
    } catch (err) {
      toast.error(err.message || 'Failed to move stage');
      loadWorkspace();
    }
  };

  const handleDeleteClient = async () => {
    if (!deleteClientId) return;
    try {
      await clientsApi.delete(deleteClientId);
      toast.success(t('deletedSuccessfully'));
      setDeleteClientId(null);
      if (detailClient?._id === deleteClientId) setDetailClient(null);
      loadWorkspace();
    } catch (err) {
      toast.error(err.message || 'Failed to delete client');
    }
  };

  // Schema Builder Actions
  const addStageDraft = () => {
    const idx = stagesDraft.length;
    setStagesDraft((prev) => [
      ...prev,
      {
        key: `stage_${idx + 1}`,
        label: `Stage ${idx + 1}`,
        color: STAGE_COLORS[idx % STAGE_COLORS.length],
        order: idx,
      },
    ]);
  };

  const updateStageDraft = (index, patch) => {
    setStagesDraft((prev) =>
      prev.map((s, i) => {
        if (i !== index) return s;
        const updated = { ...s, ...patch };
        if (patch.label !== undefined && !s._customKeyEdited) {
          updated.key = slugify(patch.label, 'stage', i);
        }
        return updated;
      })
    );
  };

  const moveStageDraft = (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= stagesDraft.length) return;
    const copy = [...stagesDraft];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setStagesDraft(copy.map((s, i) => ({ ...s, order: i })));
  };

  const removeStageDraft = (index) => {
    if (stagesDraft.length <= 1) {
      toast.error('At least one stage is required');
      return;
    }
    setStagesDraft((prev) => prev.filter((_, i) => i !== index).map((s, i) => ({ ...s, order: i })));
  };

  const addFieldDraft = () => {
    const idx = fieldsDraft.length;
    setFieldsDraft((prev) => [
      ...prev,
      {
        key: `field_${idx + 1}`,
        label: '',
        dataType: 'text',
        required: false,
        options: [],
        optionsText: '',
        placeholder: '',
        order: idx,
      },
    ]);
  };

  const updateFieldDraft = (index, patch) => {
    setFieldsDraft((prev) =>
      prev.map((f, i) => {
        if (i !== index) return f;
        const updated = { ...f, ...patch };
        if (patch.label !== undefined) {
          updated.key = slugify(patch.label, 'field', i);
        }
        return updated;
      })
    );
  };

  const moveFieldDraft = (index, dir) => {
    const target = index + dir;
    if (target < 0 || target >= fieldsDraft.length) return;
    const copy = [...fieldsDraft];
    [copy[index], copy[target]] = [copy[target], copy[index]];
    setFieldsDraft(copy.map((f, i) => ({ ...f, order: i })));
  };

  const removeFieldDraft = (index) => {
    setFieldsDraft((prev) => prev.filter((_, i) => i !== index).map((f, i) => ({ ...f, order: i })));
  };

  const handleSaveSchema = async () => {
    setSavingSchema(true);
    try {
      const cleanedStages = stagesDraft
        .filter((s) => s.label?.trim())
        .map((s, i) => ({
          key: slugify(s.key || s.label, 'stage', i),
          label: s.label.trim(),
          color: s.color || '#6366f1',
          order: i,
        }));

      const cleanedFields = fieldsDraft
        .filter((f) => f.label?.trim())
        .map((f, i) => ({
          key: slugify(f.key || f.label, 'field', i),
          label: f.label.trim(),
          dataType: f.dataType || 'text',
          required: Boolean(f.required),
          placeholder: f.placeholder || '',
          options:
            f.dataType === 'select'
              ? String(f.optionsText || '')
                  .split(',')
                  .map((o) => o.trim())
                  .filter(Boolean)
              : [],
          order: i,
        }));

      const res = await projectsApi.updateSchema(project._id, {
        clientStages: cleanedStages,
        customFields: cleanedFields,
      });

      if (res.success) {
        toast.success('Project stages & custom fields saved');
        await loadWorkspace();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to save schema');
    } finally {
      setSavingSchema(false);
    }
  };

  const handleAddMember = async () => {
    if (!memberToAdd) return;
    try {
      await projectsApi.addMember(project._id, memberToAdd);
      toast.success('Team member added');
      setMemberToAdd('');
      loadWorkspace();
    } catch (err) {
      toast.error(err.message || 'Failed to add member');
    }
  };

  const handleRemoveMember = async (userId) => {
    try {
      await projectsApi.removeMember(project._id, userId);
      toast.success('Team member removed');
      loadWorkspace();
    } catch (err) {
      toast.error(err.message || 'Failed to remove member');
    }
  };

  const handleInviteToProject = async (e) => {
    e.preventDefault();
    setInviting(true);
    try {
      const payload = {
        role: inviteRole,
        project: project._id,
        inviteMethod,
      };
      if (inviteMethod === 'email') {
        payload.email = inviteEmail.trim();
      } else if (inviteMaxUses && Number(inviteMaxUses) > 0) {
        payload.maxUses = Number(inviteMaxUses);
      }

      const res = await invitationsApi.create(payload);
      if (res.success && res.data) {
        const token = res.data.invitationToken || '';
        const targetEmail = res.data.email || '';
        const query = targetEmail
          ? `token=${token}&email=${encodeURIComponent(targetEmail)}`
          : `token=${token}`;
        const link = token ? `${window.location.origin}/?${query}` : '';
        setGeneratedInvite({
          link,
          email: targetEmail,
          method: res.data.inviteMethod || inviteMethod,
          emailSent: Boolean(res.data.emailSent),
          role: res.data.role || inviteRole,
        });
        toast.success(
          inviteMethod === 'link'
            ? 'Shareable project invite link created'
            : res.data.emailSent
              ? `Invitation emailed to ${targetEmail}`
              : `Invite link generated for ${targetEmail}`
        );
        setInviteEmail('');
        setInviteMaxUses('');
        loadProjectInvites();
      }
    } catch (err) {
      toast.error(err.message || 'Failed to send invitation');
    } finally {
      setInviting(false);
    }
  };

  const handleCopyInvite = () => {
    if (!generatedInvite?.link) return;
    navigator.clipboard.writeText(generatedInvite.link);
    setCopiedInvite(true);
    toast.success('Project invite link copied');
    setTimeout(() => setCopiedInvite(false), 2000);
  };

  const handleRevokeProjectInvite = async (inviteId) => {
    try {
      await invitationsApi.revoke(inviteId);
      toast.success('Invitation revoked');
      loadProjectInvites();
    } catch (err) {
      toast.error(err.message || 'Failed to revoke invitation');
    }
  };

  const renderCustomFieldInput = (field) => {
    const val = clientForm.customValues?.[field.key];
    const setVal = (newVal) =>
      setClientForm((prev) => ({
        ...prev,
        customValues: { ...prev.customValues, [field.key]: newVal },
      }));

    switch (field.dataType) {
      case 'textarea':
        return (
          <textarea
            rows={3}
            required={field.required}
            value={val ?? ''}
            onChange={(e) => setVal(e.target.value)}
            placeholder={field.placeholder || ''}
            className="crm-input"
          />
        );
      case 'number':
      case 'currency':
        return (
          <input
            type="number"
            step="any"
            required={field.required}
            value={val ?? ''}
            onChange={(e) => setVal(e.target.value)}
            placeholder={field.placeholder || '0'}
            className="crm-input"
          />
        );
      case 'date':
        return (
          <input
            type="date"
            required={field.required}
            value={val ?? ''}
            onChange={(e) => setVal(e.target.value)}
            className="crm-input"
          />
        );
      case 'email':
        return (
          <input
            type="email"
            required={field.required}
            value={val ?? ''}
            onChange={(e) => setVal(e.target.value)}
            placeholder={field.placeholder || 'name@company.com'}
            className="crm-input"
          />
        );
      case 'phone':
        return (
          <input
            type="tel"
            required={field.required}
            value={val ?? ''}
            onChange={(e) => setVal(e.target.value)}
            placeholder={field.placeholder || '+251 ...'}
            className="crm-input"
          />
        );
      case 'url':
        return (
          <input
            type="url"
            required={field.required}
            value={val ?? ''}
            onChange={(e) => setVal(e.target.value)}
            placeholder={field.placeholder || 'https://...'}
            className="crm-input"
          />
        );
      case 'select':
        return (
          <select
            required={field.required}
            value={val ?? ''}
            onChange={(e) => setVal(e.target.value)}
            className="crm-input"
          >
            <option value="">Select {field.label}...</option>
            {(field.options || []).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        );
      case 'boolean':
        return (
          <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', paddingTop: '0.35rem' }}>
            <input
              type="checkbox"
              checked={Boolean(val)}
              onChange={(e) => setVal(e.target.checked)}
            />
            <span style={{ fontSize: '0.88rem', color: 'var(--text-main)' }}>
              {field.placeholder || 'Yes'}
            </span>
          </label>
        );
      default:
        return (
          <input
            type="text"
            required={field.required}
            value={val ?? ''}
            onChange={(e) => setVal(e.target.value)}
            placeholder={field.placeholder || ''}
            className="crm-input"
          />
        );
    }
  };

  const formatCustomVal = (field, raw) => {
    if (raw === undefined || raw === null || raw === '') return '—';
    if (field.dataType === 'boolean') return raw ? 'Yes' : 'No';
    if (field.dataType === 'currency') return formatCurrency(Number(raw) || 0);
    if (field.dataType === 'date') return formatDate(raw);
    return String(raw);
  };

  return (
    <div style={{ padding: '1.5rem', maxWidth: '1440px', margin: '0 auto' }}>
      {/* Top Project Header */}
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
        <div style={{ display: 'flex', alignItems: 'center', gap: '0.9rem', minWidth: 0 }}>
          <button
            type="button"
            onClick={onBack}
            className="crm-btn crm-btn-secondary crm-btn-icon"
            title="Back to Projects"
          >
            <ArrowLeft size={18} />
          </button>
          <div style={{ minWidth: 0 }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
              <h1 style={{ fontFamily: 'var(--font-display)', fontSize: '1.35rem', fontWeight: 700, margin: 0 }}>
                {project.projectName}
              </h1>
              <span
                style={{
                  fontSize: '0.72rem',
                  fontWeight: 700,
                  padding: '0.2rem 0.55rem',
                  borderRadius: '6px',
                  backgroundColor: 'var(--bg-muted)',
                  color: 'var(--text-secondary)',
                }}
              >
                {project.projectCode}
              </span>
              <StatusBadge status={project.status} />
              <PriorityBadge priority={project.priority} />
            </div>
            <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              {clients.length} clients · {stages.length} custom stages · {customFields.length} custom fields
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem', flexWrap: 'wrap' }}>
          <button
            type="button"
            onClick={() => setActiveTab('schema')}
            className="crm-btn crm-btn-secondary"
          >
            <Sliders size={16} />
            <span>Customize Stages & Fields</span>
          </button>
          <button
            type="button"
            onClick={() => openAddClient()}
            className="crm-btn crm-btn-primary"
          >
            <Plus size={17} />
            <span>Add Client</span>
          </button>
        </div>
      </div>

      {/* Tabs */}
      <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1.25rem', flexWrap: 'wrap' }}>
        {[
          { id: 'clients', label: `Clients (${clients.length})`, icon: Building2 },
          { id: 'schema', label: 'Stages & Custom Fields', icon: Sliders },
          { id: 'team', label: `Team (${project.teamMembers?.length || 0})`, icon: Users },
        ].map((tab) => {
          const Icon = tab.icon;
          const active = activeTab === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveTab(tab.id)}
              className={`crm-btn ${active ? 'crm-btn-primary' : 'crm-btn-secondary'}`}
            >
              <Icon size={16} />
              <span>{tab.label}</span>
            </button>
          );
        })}
      </div>

      {/* TAB 1: CLIENTS PIPELINE */}
      {activeTab === 'clients' && (
        <div>
          <div
            className="crm-card"
            style={{
              padding: '0.9rem 1rem',
              marginBottom: '1rem',
              display: 'flex',
              flexWrap: 'wrap',
              alignItems: 'center',
              justifyContent: 'space-between',
              gap: '0.75rem',
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', gap: '0.75rem', flex: 1, minWidth: '220px', flexWrap: 'wrap' }}>
              <div style={{ position: 'relative', flex: 1, minWidth: '200px', maxWidth: '340px' }}>
                <Search
                  size={16}
                  style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
                />
                <input
                  type="text"
                  value={search}
                  onChange={(e) => setSearch(e.target.value)}
                  placeholder="Search clients or custom fields..."
                  className="crm-input"
                  style={{ paddingLeft: '2.2rem' }}
                />
              </div>

              <select
                value={stageFilter}
                onChange={(e) => setStageFilter(e.target.value)}
                className="crm-input"
                style={{ width: 'auto', minWidth: '160px' }}
              >
                <option value="">All Stages</option>
                {stages.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>

            <div style={{ display: 'flex', gap: '0.35rem' }}>
              <button
                type="button"
                onClick={() => setViewMode('tree')}
                className={`crm-btn crm-btn-icon ${viewMode === 'tree' ? 'crm-btn-primary' : 'crm-btn-secondary'}`}
                title="Hierarchical Phase Tree"
              >
                <GitBranch size={17} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('kanban')}
                className={`crm-btn crm-btn-icon ${viewMode === 'kanban' ? 'crm-btn-primary' : 'crm-btn-secondary'}`}
                title="Kanban by Stage"
              >
                <LayoutGrid size={17} />
              </button>
              <button
                type="button"
                onClick={() => setViewMode('table')}
                className={`crm-btn crm-btn-icon ${viewMode === 'table' ? 'crm-btn-primary' : 'crm-btn-secondary'}`}
                title="Table View"
              >
                <List size={17} />
              </button>
            </div>
          </div>

          {loading ? (
            <div className="crm-card" style={{ padding: '2rem', textAlign: 'center', color: 'var(--text-muted)' }}>
              {t('loading')}
            </div>
          ) : viewMode === 'tree' ? (
            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {stages.map((stage, stageIdx) => {
                const stageClients = filteredClients.filter((c) =>
                  getVisitedStageKeys(c).has(stage.key)
                );
                const isStageExpanded = expandedStages[stage.key] !== false;
                const activeCount = stageClients.filter((c) => c.stage === stage.key).length;
                const progressedCount = stageClients.length - activeCount;

                return (
                  <div
                    key={stage.key}
                    className="crm-card"
                    style={{ padding: '0.9rem 1rem', backgroundColor: 'var(--bg-surface)' }}
                  >
                    {/* Root Phase Node */}
                    <div
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        gap: '0.75rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <button
                        type="button"
                        onClick={() =>
                          setExpandedStages((prev) => ({
                            ...prev,
                            [stage.key]: !isStageExpanded,
                          }))
                        }
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          gap: '0.55rem',
                          background: 'none',
                          border: 'none',
                          padding: 0,
                          cursor: 'pointer',
                          color: 'var(--text-main)',
                        }}
                      >
                        {isStageExpanded ? <ChevronDown size={16} /> : <ChevronRight size={16} />}
                        <span
                          style={{
                            width: '11px',
                            height: '11px',
                            borderRadius: '50%',
                            backgroundColor: stage.color || '#6366f1',
                            flexShrink: 0,
                          }}
                        />
                        <span style={{ fontWeight: 700, fontSize: '0.96rem' }}>
                          {stage.label}
                        </span>
                        <span
                          style={{
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            padding: '0.12rem 0.5rem',
                            borderRadius: '999px',
                            backgroundColor: 'var(--bg-muted)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {stageClients.length} total
                        </span>
                        {activeCount > 0 && (
                          <span
                            style={{
                              fontSize: '0.72rem',
                              padding: '0.12rem 0.45rem',
                              borderRadius: '999px',
                              backgroundColor: 'rgba(16, 185, 129, 0.14)',
                              color: '#10b981',
                              fontWeight: 600,
                            }}
                          >
                            {activeCount} current
                          </span>
                        )}
                        {progressedCount > 0 && (
                          <span
                            style={{
                              fontSize: '0.72rem',
                              padding: '0.12rem 0.45rem',
                              borderRadius: '999px',
                              backgroundColor: 'rgba(99, 102, 241, 0.12)',
                              color: '#6366f1',
                              fontWeight: 600,
                            }}
                          >
                            {progressedCount} progressed
                          </span>
                        )}
                      </button>

                      <button
                        type="button"
                        onClick={() => openAddClient(stage.key)}
                        className="crm-btn crm-btn-secondary"
                        style={{ padding: '0.32rem 0.7rem', fontSize: '0.78rem' }}
                      >
                        <Plus size={14} /> Add Lead
                      </button>
                    </div>

                    {/* Child Lead Tree Nodes */}
                    {isStageExpanded && (
                      <div
                        style={{
                          marginTop: '0.75rem',
                          marginLeft: '0.6rem',
                          paddingLeft: '1.1rem',
                          borderLeft: `2px solid ${stage.color || 'var(--border-color)'}`,
                          display: 'flex',
                          flexDirection: 'column',
                          gap: '0.6rem',
                        }}
                      >
                        {stageClients.length === 0 ? (
                          <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)', padding: '0.4rem 0' }}>
                            No leads in {stage.label} yet.
                          </div>
                        ) : (
                          stageClients.map((client) => {
                            const history = getClientHistory(client);
                            const isCurrentHere = client.stage === stage.key;
                            const nextEntry = getNextStageEntry(client, stage.key);
                            const clientTreeKey = `${stage.key}:${client._id}`;
                            const isClientExpanded = expandedClients[clientTreeKey] !== false;
                            const firstIdxInStage = history.findIndex((h) => h.stage === stage.key);
                            const downstreamHistory =
                              firstIdxInStage >= 0 ? history.slice(firstIdxInStage + 1) : [];
                            const suggestedNextStage =
                              stageIdx + 1 < stages.length ? stages[stageIdx + 1] : null;

                            return (
                              <div
                                key={clientTreeKey}
                                style={{
                                  position: 'relative',
                                  borderRadius: '10px',
                                  border: '1px solid var(--border-color)',
                                  backgroundColor: isCurrentHere
                                    ? 'var(--bg-muted)'
                                    : 'var(--bg-surface)',
                                  padding: '0.75rem 0.9rem',
                                }}
                              >
                                <div
                                  style={{
                                    display: 'flex',
                                    alignItems: 'flex-start',
                                    justifyContent: 'space-between',
                                    gap: '0.75rem',
                                    flexWrap: 'wrap',
                                  }}
                                >
                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', minWidth: 0, flex: 1 }}>
                                    {downstreamHistory.length > 0 ? (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          setExpandedClients((prev) => ({
                                            ...prev,
                                            [clientTreeKey]: !isClientExpanded,
                                          }))
                                        }
                                        className="crm-btn crm-btn-ghost crm-btn-icon"
                                        style={{ padding: '0.15rem' }}
                                        title="Toggle child phase tree"
                                      >
                                        {isClientExpanded ? <ChevronDown size={15} /> : <ChevronRight size={15} />}
                                      </button>
                                    ) : (
                                      <GitBranch size={14} style={{ color: 'var(--text-muted)', flexShrink: 0 }} />
                                    )}

                                    <div
                                      onClick={() => setDetailClient(client)}
                                      style={{ cursor: 'pointer', minWidth: 0 }}
                                    >
                                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.45rem', flexWrap: 'wrap' }}>
                                        <span style={{ fontWeight: 700, fontSize: '0.9rem' }}>
                                          {client.clientName}
                                        </span>
                                        {client.companyName && (
                                          <span style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                            · {client.companyName}
                                          </span>
                                        )}
                                        {isCurrentHere ? (
                                          <span
                                            style={{
                                              fontSize: '0.68rem',
                                              fontWeight: 700,
                                              padding: '0.1rem 0.42rem',
                                              borderRadius: '999px',
                                              backgroundColor: 'rgba(16, 185, 129, 0.14)',
                                              color: '#10b981',
                                            }}
                                          >
                                            Current Phase
                                          </span>
                                        ) : (
                                          <span
                                            style={{
                                              display: 'inline-flex',
                                              alignItems: 'center',
                                              gap: '0.2rem',
                                              fontSize: '0.68rem',
                                              fontWeight: 700,
                                              padding: '0.1rem 0.42rem',
                                              borderRadius: '999px',
                                              backgroundColor: 'rgba(99, 102, 241, 0.12)',
                                              color: '#6366f1',
                                            }}
                                          >
                                            Moved <ArrowRight size={11} />{' '}
                                            {nextEntry?.label || getStageMeta(client.stage).label}
                                          </span>
                                        )}
                                      </div>
                                      {(client.email || client.phone) && (
                                        <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', marginTop: '0.15rem' }}>
                                          {[client.email, client.phone].filter(Boolean).join(' · ')}
                                        </div>
                                      )}
                                    </div>
                                  </div>

                                  <div style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', flexWrap: 'wrap' }}>
                                    {isCurrentHere && (
                                      <>
                                        {suggestedNextStage && (
                                          <button
                                            type="button"
                                            onClick={() =>
                                              handleMoveStage(client._id, suggestedNextStage.key)
                                            }
                                            className="crm-btn crm-btn-primary"
                                            style={{ padding: '0.28rem 0.65rem', fontSize: '0.74rem' }}
                                            title={`Advance to ${suggestedNextStage.label} (kept here too)`}
                                          >
                                            <span>Next: {suggestedNextStage.label}</span>
                                            <ArrowRight size={13} />
                                          </button>
                                        )}
                                        <select
                                          value={client.stage}
                                          onChange={(e) => handleMoveStage(client._id, e.target.value)}
                                          className="crm-input"
                                          style={{ fontSize: '0.74rem', padding: '0.25rem 0.45rem', width: 'auto' }}
                                        >
                                          {stages.map((s) => (
                                            <option key={s.key} value={s.key}>
                                              Move to: {s.label}
                                            </option>
                                          ))}
                                        </select>
                                      </>
                                    )}
                                    <button
                                      type="button"
                                      onClick={() => openFollowUpModal(client)}
                                      className="crm-btn crm-btn-ghost crm-btn-icon"
                                      style={{ color: 'var(--accent, #fbad18)' }}
                                      title="Log Follow-Up & Next Stage"
                                    >
                                      <CalendarCheck size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => setDetailClient(client)}
                                      className="crm-btn crm-btn-ghost crm-btn-icon"
                                      title="View details"
                                    >
                                      <Eye size={14} />
                                    </button>
                                    <button
                                      type="button"
                                      onClick={() => openEditClient(client)}
                                      className="crm-btn crm-btn-ghost crm-btn-icon"
                                      title="Edit"
                                    >
                                      <Edit size={14} />
                                    </button>
                                  </div>
                                </div>

                                {/* Nested Hierarchical Progression Tree */}
                                {downstreamHistory.length > 0 && isClientExpanded && (
                                  <div style={{ marginTop: '0.6rem', marginLeft: '1.2rem' }}>
                                    {downstreamHistory.map((step, stepIdx) => {
                                      const stepMeta = getStageMeta(step.stage);
                                      const isLastStep = stepIdx === downstreamHistory.length - 1;
                                      return (
                                        <div
                                          key={`${step.stage}-${stepIdx}`}
                                          style={{
                                            marginLeft: `${stepIdx * 16}px`,
                                            paddingLeft: '0.85rem',
                                            paddingTop: '0.35rem',
                                            paddingBottom: '0.2rem',
                                            borderLeft: `2px solid ${stepMeta.color || 'var(--border-color)'}`,
                                            display: 'flex',
                                            alignItems: 'center',
                                            gap: '0.45rem',
                                            flexWrap: 'wrap',
                                            fontSize: '0.78rem',
                                          }}
                                        >
                                          <span
                                            style={{
                                              width: '8px',
                                              height: '8px',
                                              borderRadius: '50%',
                                              backgroundColor: stepMeta.color || '#6366f1',
                                              flexShrink: 0,
                                            }}
                                          />
                                          <strong style={{ color: 'var(--text-main)' }}>
                                            {step.label || stepMeta.label}
                                          </strong>
                                          {isLastStep && (
                                            <span
                                              style={{
                                                fontSize: '0.66rem',
                                                fontWeight: 700,
                                                padding: '0.06rem 0.35rem',
                                                borderRadius: '999px',
                                                backgroundColor: 'rgba(16, 185, 129, 0.14)',
                                                color: '#10b981',
                                              }}
                                            >
                                              Current
                                            </span>
                                          )}
                                          {step.enteredAt && (
                                            <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                                              {formatDate(step.enteredAt)}
                                            </span>
                                          )}
                                          {step.movedBy?.firstName && (
                                            <span style={{ color: 'var(--text-muted)', fontSize: '0.72rem' }}>
                                              by {step.movedBy.firstName}
                                            </span>
                                          )}
                                          {step.note && (
                                            <span style={{ color: 'var(--text-secondary)', fontStyle: 'italic', fontSize: '0.72rem' }}>
                                              — {step.note}
                                            </span>
                                          )}
                                        </div>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          ) : viewMode === 'kanban' ? (
            <div
              style={{
                display: 'grid',
                gridTemplateColumns: `repeat(${Math.max(stages.length, 1)}, minmax(270px, 1fr))`,
                gap: '1rem',
                overflowX: 'auto',
                paddingBottom: '0.5rem',
              }}
            >
              {stages.map((stage) => {
                const stageClients = filteredClients.filter((c) =>
                  getVisitedStageKeys(c).has(stage.key)
                );
                return (
                  <div
                    key={stage.key}
                    className="crm-card"
                    style={{
                      padding: '0.85rem',
                      backgroundColor: 'var(--bg-muted)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.75rem',
                      minHeight: '340px',
                    }}
                  >
                    <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.5rem' }}>
                        <span
                          style={{
                            width: '10px',
                            height: '10px',
                            borderRadius: '50%',
                            backgroundColor: stage.color || '#6366f1',
                          }}
                        />
                        <strong style={{ fontSize: '0.9rem', color: 'var(--text-main)' }}>{stage.label}</strong>
                        <span
                          style={{
                            fontSize: '0.74rem',
                            fontWeight: 700,
                            padding: '0.1rem 0.45rem',
                            borderRadius: '999px',
                            backgroundColor: 'var(--bg-surface)',
                            color: 'var(--text-secondary)',
                          }}
                        >
                          {stageClients.length}
                        </span>
                      </div>
                      <button
                        type="button"
                        onClick={() => openAddClient(stage.key)}
                        className="crm-btn crm-btn-ghost crm-btn-icon"
                        title={`Add client to ${stage.label}`}
                      >
                        <Plus size={15} />
                      </button>
                    </div>

                    <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
                      {stageClients.map((client) => {
                        const isCurrentStage = client.stage === stage.key;
                        const nextEntry = getNextStageEntry(client, stage.key);
                        return (
                        <div
                          key={`${stage.key}-${client._id}`}
                          className="crm-card"
                          style={{
                            padding: '0.9rem',
                            backgroundColor: 'var(--bg-surface)',
                            opacity: isCurrentStage ? 1 : 0.85,
                            borderLeft: isCurrentStage
                              ? undefined
                              : `3px solid ${stage.color || '#6366f1'}`,
                          }}
                        >
                          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                            <div
                              onClick={() => setDetailClient(client)}
                              style={{ cursor: 'pointer', minWidth: 0, flex: 1 }}
                            >
                              <div style={{ fontWeight: 700, fontSize: '0.92rem', color: 'var(--text-main)' }}>
                                {client.clientName}
                              </div>
                              {client.companyName && (
                                <div style={{ fontSize: '0.78rem', color: 'var(--text-secondary)' }}>
                                  {client.companyName}
                                </div>
                              )}
                              {!isCurrentStage && (
                                <div
                                  style={{
                                    marginTop: '0.3rem',
                                    display: 'inline-flex',
                                    alignItems: 'center',
                                    gap: '0.25rem',
                                    fontSize: '0.68rem',
                                    fontWeight: 700,
                                    padding: '0.1rem 0.42rem',
                                    borderRadius: '999px',
                                    backgroundColor: 'rgba(99, 102, 241, 0.12)',
                                    color: '#6366f1',
                                  }}
                                >
                                  <GitBranch size={11} />
                                  <span>
                                    Progressed → {nextEntry?.label || getStageMeta(client.stage).label}
                                  </span>
                                </div>
                              )}
                            </div>
                            <div style={{ display: 'flex', gap: '0.2rem' }}>
                              <button
                                type="button"
                                onClick={() => openFollowUpModal(client)}
                                className="crm-btn crm-btn-ghost crm-btn-icon"
                                style={{ color: 'var(--accent, #fbad18)' }}
                                title="Log Follow-Up & Next Stage"
                              >
                                <CalendarCheck size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => openEditClient(client)}
                                className="crm-btn crm-btn-ghost crm-btn-icon"
                                title="Edit client"
                              >
                                <Edit size={14} />
                              </button>
                              <button
                                type="button"
                                onClick={() => setDeleteClientId(client._id)}
                                className="crm-btn crm-btn-ghost crm-btn-icon"
                                style={{ color: 'var(--danger)' }}
                                title="Delete client"
                              >
                                <Trash2 size={14} />
                              </button>
                            </div>
                          </div>

                          {(client.email || client.phone) && (
                            <div style={{ marginTop: '0.5rem', fontSize: '0.76rem', color: 'var(--text-muted)', display: 'flex', flexDirection: 'column', gap: '0.15rem' }}>
                              {client.email && (
                                <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                  <Mail size={12} /> {client.email}
                                </span>
                              )}
                              {client.phone && (
                                <span style={{ display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                                  <Phone size={12} /> {client.phone}
                                </span>
                              )}
                            </div>
                          )}

                          {customFields.length > 0 && (
                            <div style={{ marginTop: '0.6rem', display: 'flex', flexWrap: 'wrap', gap: '0.35rem' }}>
                              {customFields.slice(0, 3).map((f) => {
                                const v = client.customValues?.[f.key];
                                if (v === undefined || v === null || v === '') return null;
                                return (
                                  <span
                                    key={f.key}
                                    style={{
                                      fontSize: '0.7rem',
                                      padding: '0.15rem 0.45rem',
                                      borderRadius: '6px',
                                      backgroundColor: 'var(--bg-muted)',
                                      color: 'var(--text-secondary)',
                                    }}
                                  >
                                    {f.label}: <strong>{formatCustomVal(f, v)}</strong>
                                  </span>
                                );
                              })}
                            </div>
                          )}

                          {isCurrentStage && (
                            <div style={{ marginTop: '0.65rem', paddingTop: '0.55rem', borderTop: '1px solid var(--border-color)' }}>
                              <select
                                value={client.stage}
                                onChange={(e) => handleMoveStage(client._id, e.target.value)}
                                className="crm-input"
                                style={{ fontSize: '0.76rem', padding: '0.3rem 0.5rem' }}
                              >
                                {stages.map((s) => (
                                  <option key={s.key} value={s.key}>
                                    Stage: {s.label}
                                  </option>
                                ))}
                              </select>
                            </div>
                          )}
                        </div>
                        );
                      })}
                      {stageClients.length === 0 && (
                        <div style={{ textAlign: 'center', padding: '1.5rem 0.5rem', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                          No clients in {stage.label}
                        </div>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          ) : filteredClients.length === 0 ? (
            <EmptyState
              icon={Building2}
              title="No clients in this project yet"
              description="Add your first client to this project or customize your stages and fields."
              action={
                <button type="button" onClick={() => openAddClient()} className="crm-btn crm-btn-primary">
                  <Plus size={16} /> Add Client
                </button>
              }
            />
          ) : (
            <div className="crm-card" style={{ overflowX: 'auto' }}>
              <table className="crm-table">
                <thead>
                  <tr>
                    <th>Client</th>
                    <th>Contact</th>
                    <th>Stage</th>
                    {customFields.map((f) => (
                      <th key={f.key}>{f.label}</th>
                    ))}
                    <th style={{ textAlign: 'right' }}>Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {filteredClients.map((client) => (
                    <tr key={client._id}>
                      <td>
                        <div style={{ fontWeight: 600 }}>{client.clientName}</div>
                        {client.companyName && (
                          <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{client.companyName}</div>
                        )}
                      </td>
                      <td>
                        <div style={{ fontSize: '0.82rem' }}>{client.email || '—'}</div>
                        <div style={{ fontSize: '0.76rem', color: 'var(--text-muted)' }}>{client.phone || ''}</div>
                      </td>
                      <td>
                        <select
                          value={client.stage}
                          onChange={(e) => handleMoveStage(client._id, e.target.value)}
                          className="crm-input"
                          style={{ fontSize: '0.8rem', padding: '0.3rem 0.5rem', width: 'auto' }}
                        >
                          {stages.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.label}
                            </option>
                          ))}
                        </select>
                      </td>
                      {customFields.map((f) => (
                        <td key={f.key} style={{ fontSize: '0.83rem' }}>
                          {formatCustomVal(f, client.customValues?.[f.key])}
                        </td>
                      ))}
                      <td style={{ textAlign: 'right' }}>
                        <div style={{ display: 'inline-flex', gap: '0.25rem' }}>
                          <button
                            type="button"
                            onClick={() => openFollowUpModal(client)}
                            className="crm-btn crm-btn-ghost crm-btn-icon"
                            style={{ color: 'var(--accent, #fbad18)' }}
                            title="Log Follow-Up & Next Stage"
                          >
                            <CalendarCheck size={15} />
                          </button>
                          <button type="button" onClick={() => setDetailClient(client)} className="crm-btn crm-btn-ghost crm-btn-icon" title="View">
                            <Eye size={15} />
                          </button>
                          <button type="button" onClick={() => openEditClient(client)} className="crm-btn crm-btn-ghost crm-btn-icon" title="Edit">
                            <Edit size={15} />
                          </button>
                          <button type="button" onClick={() => setDeleteClientId(client._id)} className="crm-btn crm-btn-ghost crm-btn-icon" style={{ color: 'var(--danger)' }} title="Delete">
                            <Trash2 size={15} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      )}

      {/* TAB 2: CUSTOM STAGES & CUSTOM FIELDS SCHEMA BUILDER */}
      {activeTab === 'schema' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(360px, 1fr))', gap: '1.25rem' }}>
          {/* Custom Stages */}
          <div className="crm-card" style={{ padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Custom Client Stages</h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Define the pipeline stages for clients in this project.
                </p>
              </div>
              <button type="button" onClick={addStageDraft} className="crm-btn crm-btn-secondary">
                <Plus size={15} /> Add Stage
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.65rem' }}>
              {stagesDraft.map((stage, idx) => (
                <div
                  key={idx}
                  style={{
                    display: 'flex',
                    alignItems: 'center',
                    gap: '0.5rem',
                    padding: '0.6rem',
                    borderRadius: '10px',
                    border: '1px solid var(--border-color)',
                    backgroundColor: 'var(--bg-muted)',
                  }}
                >
                  <input
                    type="color"
                    value={stage.color || '#6366f1'}
                    onChange={(e) => updateStageDraft(idx, { color: e.target.value })}
                    style={{ width: '34px', height: '34px', border: 'none', background: 'none', cursor: 'pointer', padding: 0 }}
                    title="Stage color"
                  />
                  <input
                    type="text"
                    value={stage.label}
                    onChange={(e) => updateStageDraft(idx, { label: e.target.value })}
                    placeholder="Stage name (e.g. Discovery)"
                    className="crm-input"
                    style={{ flex: 1 }}
                  />
                  <button type="button" onClick={() => moveStageDraft(idx, -1)} className="crm-btn crm-btn-ghost crm-btn-icon" title="Move up">
                    <ArrowUp size={14} />
                  </button>
                  <button type="button" onClick={() => moveStageDraft(idx, 1)} className="crm-btn crm-btn-ghost crm-btn-icon" title="Move down">
                    <ArrowDown size={14} />
                  </button>
                  <button type="button" onClick={() => removeStageDraft(idx)} className="crm-btn crm-btn-ghost crm-btn-icon" style={{ color: 'var(--danger)' }} title="Remove">
                    <Trash2 size={14} />
                  </button>
                </div>
              ))}
            </div>
          </div>

          {/* Custom Fields */}
          <div className="crm-card" style={{ padding: '1.25rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '1rem' }}>
              <div>
                <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700 }}>Custom Client Fields</h3>
                <p style={{ margin: '0.2rem 0 0 0', fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  Add custom fields and datatypes collected for each client in this project.
                </p>
              </div>
              <button type="button" onClick={addFieldDraft} className="crm-btn crm-btn-secondary">
                <Plus size={15} /> Add Field
              </button>
            </div>

            {fieldsDraft.length === 0 ? (
              <div style={{ padding: '1.5rem', textAlign: 'center', color: 'var(--text-muted)', fontSize: '0.85rem', border: '1px dashed var(--border-color)', borderRadius: '10px' }}>
                No custom fields yet. Click "Add Field" to define custom datatypes (e.g. Budget, Industry, Contract Date).
              </div>
            ) : (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.75rem' }}>
                {fieldsDraft.map((field, idx) => (
                  <div
                    key={idx}
                    style={{
                      padding: '0.75rem',
                      borderRadius: '10px',
                      border: '1px solid var(--border-color)',
                      backgroundColor: 'var(--bg-muted)',
                      display: 'flex',
                      flexDirection: 'column',
                      gap: '0.5rem',
                    }}
                  >
                    <div style={{ display: 'flex', gap: '0.5rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        value={field.label}
                        onChange={(e) => updateFieldDraft(idx, { label: e.target.value })}
                        placeholder="Field label (e.g. Monthly Budget)"
                        className="crm-input"
                        style={{ flex: 2, minWidth: '150px' }}
                      />
                      <select
                        value={field.dataType}
                        onChange={(e) => updateFieldDraft(idx, { dataType: e.target.value })}
                        className="crm-input"
                        style={{ flex: 1, minWidth: '130px' }}
                      >
                        {DATA_TYPE_OPTIONS.map((dt) => (
                          <option key={dt.value} value={dt.value}>
                            {dt.label}
                          </option>
                        ))}
                      </select>
                      <button type="button" onClick={() => moveFieldDraft(idx, -1)} className="crm-btn crm-btn-ghost crm-btn-icon">
                        <ArrowUp size={14} />
                      </button>
                      <button type="button" onClick={() => moveFieldDraft(idx, 1)} className="crm-btn crm-btn-ghost crm-btn-icon">
                        <ArrowDown size={14} />
                      </button>
                      <button type="button" onClick={() => removeFieldDraft(idx)} className="crm-btn crm-btn-ghost crm-btn-icon" style={{ color: 'var(--danger)' }}>
                        <Trash2 size={14} />
                      </button>
                    </div>

                    <div style={{ display: 'flex', gap: '0.65rem', alignItems: 'center', flexWrap: 'wrap' }}>
                      <input
                        type="text"
                        value={field.placeholder || ''}
                        onChange={(e) => updateFieldDraft(idx, { placeholder: e.target.value })}
                        placeholder="Placeholder (optional)"
                        className="crm-input"
                        style={{ flex: 1, minWidth: '140px', fontSize: '0.82rem' }}
                      />
                      <label style={{ display: 'flex', alignItems: 'center', gap: '0.35rem', fontSize: '0.82rem', cursor: 'pointer' }}>
                        <input
                          type="checkbox"
                          checked={Boolean(field.required)}
                          onChange={(e) => updateFieldDraft(idx, { required: e.target.checked })}
                        />
                        Required
                      </label>
                    </div>

                    {field.dataType === 'select' && (
                      <input
                        type="text"
                        value={field.optionsText || ''}
                        onChange={(e) => updateFieldDraft(idx, { optionsText: e.target.value })}
                        placeholder="Dropdown options (comma separated, e.g. Starter, Pro, Enterprise)"
                        className="crm-input"
                        style={{ fontSize: '0.82rem' }}
                      />
                    )}
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ gridColumn: '1 / -1', display: 'flex', justifyContent: 'flex-end' }}>
            <button
              type="button"
              onClick={handleSaveSchema}
              disabled={savingSchema}
              className="crm-btn crm-btn-primary"
              style={{ padding: '0.7rem 1.4rem' }}
            >
              <Save size={16} />
              <span>{savingSchema ? 'Saving...' : 'Save Stages & Custom Fields'}</span>
            </button>
          </div>
        </div>
      )}

      {/* TAB 3: TEAM & INVITE */}
      {activeTab === 'team' && (
        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(320px, 1fr))', gap: '1.25rem' }}>
          <div className="crm-card" style={{ padding: '1.25rem' }}>
            <h3 style={{ margin: '0 0 1rem 0', fontSize: '1.05rem', fontWeight: 700 }}>Project Team Members</h3>
            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '1rem' }}>
              <select
                value={memberToAdd}
                onChange={(e) => setMemberToAdd(e.target.value)}
                className="crm-input"
                style={{ flex: 1 }}
              >
                <option value="">Select workspace user...</option>
                {usersList.map((u) => (
                  <option key={u._id} value={u._id}>
                    {u.firstName} {u.lastName} ({u.email})
                  </option>
                ))}
              </select>
              <button type="button" onClick={handleAddMember} className="crm-btn crm-btn-primary">
                Add
              </button>
            </div>

            <div style={{ display: 'flex', flexDirection: 'column', gap: '0.6rem' }}>
              {(project.teamMembers || []).length === 0 ? (
                <p style={{ fontSize: '0.84rem', color: 'var(--text-muted)' }}>No team members assigned yet.</p>
              ) : (
                project.teamMembers.map((m) => {
                  const u = m.user || m;
                  return (
                    <div
                      key={u._id}
                      style={{
                        display: 'flex',
                        alignItems: 'center',
                        justifyContent: 'space-between',
                        padding: '0.6rem 0.75rem',
                        borderRadius: '10px',
                        border: '1px solid var(--border-color)',
                      }}
                    >
                      <div style={{ display: 'flex', alignItems: 'center', gap: '0.6rem' }}>
                        <Avatar name={`${u.firstName || ''} ${u.lastName || ''}`} src={u.avatar} size="sm" />
                        <div>
                          <div style={{ fontWeight: 600, fontSize: '0.88rem' }}>
                            {u.firstName} {u.lastName}
                          </div>
                          <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)' }}>{u.email}</div>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={() => handleRemoveMember(u._id)}
                        className="crm-btn crm-btn-ghost crm-btn-icon"
                        style={{ color: 'var(--danger)' }}
                      >
                        <Trash2 size={14} />
                      </button>
                    </div>
                  );
                })
              )}
            </div>
          </div>

          <div className="crm-card" style={{ padding: '1.25rem' }}>
            <h3 style={{ margin: '0 0 0.4rem 0', fontSize: '1.05rem', fontWeight: 700 }}>
              Invite to {project.projectName}
            </h3>
            <p style={{ margin: '0 0 1rem 0', fontSize: '0.82rem', color: 'var(--text-muted)' }}>
              Invite teammates directly to this project by email or with a shareable join link.
            </p>

            <div style={{ display: 'flex', gap: '0.5rem', marginBottom: '0.9rem' }}>
              <button
                type="button"
                onClick={() => setInviteMethod('email')}
                className={`crm-btn ${inviteMethod === 'email' ? 'crm-btn-primary' : 'crm-btn-secondary'}`}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <Mail size={15} /> By Email
              </button>
              <button
                type="button"
                onClick={() => setInviteMethod('link')}
                className={`crm-btn ${inviteMethod === 'link' ? 'crm-btn-primary' : 'crm-btn-secondary'}`}
                style={{ flex: 1, justifyContent: 'center' }}
              >
                <Link2 size={15} /> By Link
              </button>
            </div>

            <form onSubmit={handleInviteToProject} style={{ display: 'flex', flexDirection: 'column', gap: '0.85rem' }}>
              {inviteMethod === 'email' ? (
                <div>
                  <label className="crm-label">Email Address *</label>
                  <input
                    type="email"
                    required
                    value={inviteEmail}
                    onChange={(e) => setInviteEmail(e.target.value)}
                    placeholder="teammate@company.com"
                    className="crm-input"
                  />
                </div>
              ) : (
                <div>
                  <label className="crm-label">Max Uses (Optional)</label>
                  <input
                    type="number"
                    min="1"
                    value={inviteMaxUses}
                    onChange={(e) => setInviteMaxUses(e.target.value)}
                    placeholder="Unlimited until revoked or expired"
                    className="crm-input"
                  />
                </div>
              )}

              <div>
                <label className="crm-label">Role</label>
                <select value={inviteRole} onChange={(e) => setInviteRole(e.target.value)} className="crm-input">
                  <option value="member">Member</option>
                  <option value="sales">Sales</option>
                  <option value="developer">Developer</option>
                  <option value="manager">Manager</option>
                </select>
              </div>
              <button type="submit" disabled={inviting} className="crm-btn crm-btn-primary">
                {inviteMethod === 'link' ? <Link2 size={16} /> : <UserPlus size={16} />}
                <span>
                  {inviting
                    ? 'Creating...'
                    : inviteMethod === 'link'
                      ? 'Generate Project Link'
                      : 'Send Project Invitation'}
                </span>
              </button>
            </form>

            {generatedInvite?.link && (
              <div
                style={{
                  marginTop: '1rem',
                  padding: '0.8rem',
                  borderRadius: '10px',
                  backgroundColor: 'var(--bg-muted)',
                  border: '1px solid var(--border-color)',
                  display: 'flex',
                  flexDirection: 'column',
                  gap: '0.55rem',
                }}
              >
                <div style={{ fontSize: '0.78rem', fontWeight: 600 }}>
                  {generatedInvite.method === 'link'
                    ? 'Shareable link ready — send this to anyone to join this project:'
                    : generatedInvite.emailSent
                      ? `Email sent to ${generatedInvite.email}. Direct join link:`
                      : `Link generated for ${generatedInvite.email}:`}
                </div>
                <div style={{ display: 'flex', gap: '0.4rem' }}>
                  <input
                    type="text"
                    readOnly
                    value={generatedInvite.link}
                    className="crm-input"
                    style={{ fontSize: '0.78rem', flex: 1 }}
                  />
                  <button type="button" onClick={handleCopyInvite} className="crm-btn crm-btn-secondary">
                    {copiedInvite ? <Check size={14} /> : <Copy size={14} />}
                    <span>{copiedInvite ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>
                <a
                  href={`mailto:${generatedInvite.email ? encodeURIComponent(generatedInvite.email) : ''}?subject=${encodeURIComponent(
                    `Invitation to join ${project.projectName} (${project.projectCode})`
                  )}&body=${encodeURIComponent(
                    `Hello,\n\nYou are invited to join project "${project.projectName}" (${project.projectCode}) as ${generatedInvite.role}.\n\nOpen this link to join:\n${generatedInvite.link}\n`
                  )}`}
                  className="crm-btn crm-btn-secondary"
                  style={{ justifyContent: 'center', textDecoration: 'none', fontSize: '0.8rem' }}
                >
                  <Mail size={14} /> Send via Email App
                </a>
              </div>
            )}

            <div style={{ marginTop: '1.25rem', borderTop: '1px solid var(--border-color)', paddingTop: '0.9rem' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
                Project Invitations ({projectInvites.length})
              </div>
              {loadingInvites ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>Loading invitations...</div>
              ) : projectInvites.length === 0 ? (
                <div style={{ fontSize: '0.8rem', color: 'var(--text-muted)' }}>
                  No invitations created for this project yet.
                </div>
              ) : (
                <div style={{ display: 'flex', flexDirection: 'column', gap: '0.45rem', maxHeight: '220px', overflowY: 'auto' }}>
                  {projectInvites.map((inv) => {
                    const isLink = inv.inviteMethod === 'link' || !inv.email;
                    return (
                      <div
                        key={inv._id}
                        style={{
                          display: 'flex',
                          alignItems: 'center',
                          justifyContent: 'space-between',
                          gap: '0.5rem',
                          padding: '0.5rem 0.65rem',
                          borderRadius: '8px',
                          backgroundColor: 'var(--bg-muted)',
                          fontSize: '0.8rem',
                        }}
                      >
                        <div style={{ minWidth: 0 }}>
                          <div style={{ fontWeight: 600, display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                            {isLink ? <Link2 size={12} /> : <Mail size={12} />}
                            <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                              {isLink
                                ? `Link (${inv.usesCount || 0}${inv.maxUses ? `/${inv.maxUses}` : ''} joined)`
                                : inv.email}
                            </span>
                          </div>
                          <div style={{ fontSize: '0.72rem', color: 'var(--text-muted)', marginTop: '0.1rem' }}>
                            Role: {inv.role} · Status: {inv.status}
                          </div>
                        </div>
                        {inv.status === 'pending' && (
                          <button
                            type="button"
                            onClick={() => handleRevokeProjectInvite(inv._id)}
                            className="crm-btn crm-btn-ghost crm-btn-icon"
                            style={{ color: 'var(--danger)' }}
                            title="Revoke"
                          >
                            <Trash2 size={14} />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Add / Edit Client Modal */}
      <Modal
        isOpen={isClientModalOpen}
        onClose={() => setIsClientModalOpen(false)}
        title={editingClient ? `Edit Client · ${project.projectName}` : `Add Client to ${project.projectName}`}
        size="lg"
      >
        <form onSubmit={handleSaveClient} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div className="crm-form-grid">
            <div>
              <label className="crm-label">Client Name *</label>
              <input
                type="text"
                required
                value={clientForm.clientName}
                onChange={(e) => setClientForm({ ...clientForm, clientName: e.target.value })}
                placeholder="e.g. Acme Corp / Sara Tesfaye"
                className="crm-input"
              />
            </div>
            <div>
              <label className="crm-label">Company Name</label>
              <input
                type="text"
                value={clientForm.companyName}
                onChange={(e) => setClientForm({ ...clientForm, companyName: e.target.value })}
                placeholder="Optional"
                className="crm-input"
              />
            </div>
          </div>

          <div className="crm-form-grid">
            <div>
              <label className="crm-label">Email</label>
              <input
                type="email"
                value={clientForm.email}
                onChange={(e) => setClientForm({ ...clientForm, email: e.target.value })}
                placeholder="client@company.com"
                className="crm-input"
              />
            </div>
            <div>
              <label className="crm-label">Phone</label>
              <input
                type="text"
                value={clientForm.phone}
                onChange={(e) => setClientForm({ ...clientForm, phone: e.target.value })}
                placeholder="+251 911 ..."
                className="crm-input"
              />
            </div>
          </div>

          <div className="crm-form-grid">
            <div>
              <label className="crm-label">Stage *</label>
              <select
                value={clientForm.stage}
                onChange={(e) => setClientForm({ ...clientForm, stage: e.target.value })}
                className="crm-input"
              >
                {stages.map((s) => (
                  <option key={s.key} value={s.key}>
                    {s.label}
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="crm-label">Estimated Value</label>
              <input
                type="number"
                min="0"
                value={clientForm.estimatedValue}
                onChange={(e) => setClientForm({ ...clientForm, estimatedValue: e.target.value })}
                placeholder="0"
                className="crm-input"
              />
            </div>
          </div>

          {customFields.length > 0 && (
            <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.85rem' }}>
              <div style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.75rem' }}>
                Project Custom Fields
              </div>
              <div className="crm-form-grid">
                {customFields.map((field) => (
                  <div key={field.key} style={field.dataType === 'textarea' ? { gridColumn: '1 / -1' } : undefined}>
                    <label className="crm-label">
                      {field.label} {field.required ? '*' : ''}
                    </label>
                    {renderCustomFieldInput(field)}
                  </div>
                ))}
              </div>
            </div>
          )}

          <div>
            <label className="crm-label">Notes</label>
            <textarea
              rows={2}
              value={clientForm.notes}
              onChange={(e) => setClientForm({ ...clientForm, notes: e.target.value })}
              placeholder="Additional notes..."
              className="crm-input"
            />
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.35rem' }}>
            <button type="button" onClick={() => setIsClientModalOpen(false)} className="crm-btn crm-btn-secondary">
              {t('cancel')}
            </button>
            <button type="submit" disabled={savingClient} className="crm-btn crm-btn-primary">
              <Check size={16} />
              <span>{savingClient ? 'Saving...' : editingClient ? 'Save Changes' : 'Add Client'}</span>
            </button>
          </div>
        </form>
      </Modal>

      {/* Client Detail Drawer */}
      <Drawer
        isOpen={Boolean(detailClient)}
        onClose={() => setDetailClient(null)}
        title={detailClient?.clientName || 'Client Details'}
      >
        {detailClient && (
          <div style={{ display: 'flex', flexDirection: 'column', gap: '1rem' }}>
            <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
              <span style={{ fontSize: '0.84rem', color: 'var(--text-secondary)' }}>
                {detailClient.companyName || 'Individual / Direct'}
              </span>
              <span
                style={{
                  fontSize: '0.76rem',
                  fontWeight: 700,
                  padding: '0.25rem 0.6rem',
                  borderRadius: '999px',
                  backgroundColor: 'var(--bg-muted)',
                  color: 'var(--text-main)',
                }}
              >
                {stages.find((s) => s.key === detailClient.stage)?.label || detailClient.stage}
              </span>
            </div>

            <div className="crm-card" style={{ padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
              <div><strong>Email:</strong> {detailClient.email || '—'}</div>
              <div><strong>Phone:</strong> {detailClient.phone || '—'}</div>
              <div><strong>Estimated Value:</strong> {formatCurrency(detailClient.estimatedValue || 0)}</div>
              {detailClient.notes && <div><strong>Notes:</strong> {detailClient.notes}</div>}
            </div>

            <div className="crm-card" style={{ padding: '0.9rem' }}>
              <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.55rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
                <GitBranch size={15} /> Phase Hierarchy Tree
              </div>
              <div style={{ display: 'flex', flexDirection: 'column', gap: '0.35rem' }}>
                {getClientHistory(detailClient).map((step, idx, arr) => {
                  const meta = getStageMeta(step.stage);
                  const isCurrent = idx === arr.length - 1;
                  return (
                    <div
                      key={`${step.stage}-${idx}`}
                      style={{
                        marginLeft: `${idx * 14}px`,
                        paddingLeft: '0.7rem',
                        borderLeft: `2px solid ${meta.color || 'var(--border-color)'}`,
                        fontSize: '0.82rem',
                        display: 'flex',
                        alignItems: 'center',
                        gap: '0.45rem',
                        flexWrap: 'wrap',
                      }}
                    >
                      <span
                        style={{
                          width: '8px',
                          height: '8px',
                          borderRadius: '50%',
                          backgroundColor: meta.color || '#6366f1',
                          flexShrink: 0,
                        }}
                      />
                      <strong>{step.label || meta.label}</strong>
                      {isCurrent && (
                        <span
                          style={{
                            fontSize: '0.66rem',
                            fontWeight: 700,
                            padding: '0.06rem 0.35rem',
                            borderRadius: '999px',
                            backgroundColor: 'rgba(16, 185, 129, 0.14)',
                            color: '#10b981',
                          }}
                        >
                          Current
                        </span>
                      )}
                      {step.enteredAt && (
                        <span style={{ fontSize: '0.72rem', color: 'var(--text-muted)' }}>
                          {formatDate(step.enteredAt)}
                        </span>
                      )}
                    </div>
                  );
                })}
              </div>
            </div>

            {customFields.length > 0 && (
              <div className="crm-card" style={{ padding: '0.9rem', display: 'flex', flexDirection: 'column', gap: '0.5rem' }}>
                <div style={{ fontWeight: 700, fontSize: '0.85rem', marginBottom: '0.25rem' }}>Custom Fields</div>
                {customFields.map((f) => (
                  <div key={f.key} style={{ display: 'flex', justifyContent: 'space-between', fontSize: '0.86rem', borderBottom: '1px solid var(--border-color)', paddingBottom: '0.35rem' }}>
                    <span style={{ color: 'var(--text-muted)' }}>{f.label}</span>
                    <span style={{ fontWeight: 600 }}>{formatCustomVal(f, detailClient.customValues?.[f.key])}</span>
                  </div>
                ))}
              </div>
            )}

            <div style={{ display: 'flex', gap: '0.5rem' }}>
              <button
                type="button"
                onClick={() => {
                  const target = detailClient;
                  setDetailClient(null);
                  openFollowUpModal(target);
                }}
                className="crm-btn crm-btn-secondary"
              >
                <CalendarCheck size={15} /> Log Follow-Up
              </button>
              <button
                type="button"
                onClick={() => {
                  const target = detailClient;
                  setDetailClient(null);
                  openEditClient(target);
                }}
                className="crm-btn crm-btn-primary"
                style={{ flex: 1 }}
              >
                <Edit size={15} /> Edit Client
              </button>
              <button
                type="button"
                onClick={() => setDeleteClientId(detailClient._id)}
                className="crm-btn crm-btn-secondary"
                style={{ color: 'var(--danger)' }}
              >
                <Trash2 size={15} /> Delete
              </button>
            </div>
          </div>
        )}
      </Drawer>

      {/* Stage-by-Stage Follow-Up & Reminder Modal */}
      <Modal
        isOpen={Boolean(followUpClient)}
        onClose={() => setFollowUpClient(null)}
        title={`Follow-Up & Stage Log · ${followUpClient?.clientName || ''}`}
        size="lg"
      >
        <form onSubmit={handleSubmitFollowUp} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div className="crm-form-grid">
            <div>
              <label className="crm-label">Action Type</label>
              <select
                value={followUpForm.type}
                onChange={(e) => setFollowUpForm({ ...followUpForm, type: e.target.value })}
                className="crm-input"
              >
                <option value="call">Phone Call</option>
                <option value="email">Email</option>
                <option value="meeting">Meeting</option>
                <option value="demo">Product Demo</option>
                <option value="whatsapp">WhatsApp</option>
                <option value="telegram">Telegram</option>
                <option value="other">Other</option>
              </select>
            </div>
            <div>
              <label className="crm-label">Result / Outcome *</label>
              <select
                value={followUpForm.outcome}
                onChange={(e) => setFollowUpForm({ ...followUpForm, outcome: e.target.value })}
                className="crm-input"
              >
                <option value="connected_interested">Connected — Interested</option>
                <option value="meeting_scheduled">Meeting Scheduled</option>
                <option value="quote_sent">Proposal / Quote Sent</option>
                <option value="no_answer_voicemail">No Answer / Voicemail</option>
                <option value="rescheduled">Rescheduled</option>
                <option value="won_converted">Won / Converted</option>
                <option value="lost_disqualified">Lost / Disqualified</option>
              </select>
            </div>
          </div>

          <div>
            <label className="crm-label">Result Notes</label>
            <textarea
              rows={2}
              value={followUpForm.outcomeNotes}
              onChange={(e) => setFollowUpForm({ ...followUpForm, outcomeNotes: e.target.value })}
              placeholder="What happened in this stage?"
              className="crm-input"
            />
          </div>

          <div>
            <label className="crm-label">Update Current Stage</label>
            <select
              value={followUpForm.moveToStage}
              onChange={(e) => setFollowUpForm({ ...followUpForm, moveToStage: e.target.value })}
              className="crm-input"
            >
              {stages.map((s) => (
                <option key={s.key} value={s.key}>
                  {s.label}
                </option>
              ))}
            </select>
          </div>

          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.85rem' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, textTransform: 'uppercase', color: 'var(--text-muted)', marginBottom: '0.65rem', display: 'flex', alignItems: 'center', gap: '0.4rem' }}>
              <Clock size={14} /> Schedule Next Action & Reminder (Optional)
            </div>
            <div className="crm-form-grid">
              <div>
                <label className="crm-label">Next Action</label>
                <input
                  type="text"
                  value={followUpForm.nextActionTitle}
                  onChange={(e) => setFollowUpForm({ ...followUpForm, nextActionTitle: e.target.value })}
                  placeholder="e.g. Send contract or follow up"
                  className="crm-input"
                />
              </div>
              <div>
                <label className="crm-label">Next Action Stage</label>
                <select
                  value={followUpForm.nextActionStage}
                  onChange={(e) => setFollowUpForm({ ...followUpForm, nextActionStage: e.target.value })}
                  className="crm-input"
                >
                  {stages.map((s) => (
                    <option key={s.key} value={s.key}>
                      {s.label}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="crm-form-grid" style={{ marginTop: '0.65rem', alignItems: 'center' }}>
              <div>
                <label className="crm-label">Next Follow-Up Date & Time</label>
                <input
                  type="datetime-local"
                  value={followUpForm.nextFollowUpAt}
                  onChange={(e) => setFollowUpForm({ ...followUpForm, nextFollowUpAt: e.target.value })}
                  className="crm-input"
                />
              </div>
              <label style={{ display: 'flex', alignItems: 'center', gap: '0.5rem', cursor: 'pointer', paddingTop: '1.2rem', fontSize: '0.85rem' }}>
                <input
                  type="checkbox"
                  checked={followUpForm.sendReminder}
                  onChange={(e) => setFollowUpForm({ ...followUpForm, sendReminder: e.target.checked })}
                />
                <span>Send reminder notification when due</span>
              </label>
            </div>
          </div>

          {/* Previous Stage Logs */}
          <div style={{ borderTop: '1px solid var(--border-color)', paddingTop: '0.75rem' }}>
            <div style={{ fontSize: '0.8rem', fontWeight: 700, color: 'var(--text-muted)', marginBottom: '0.5rem' }}>
              Stage & Follow-Up History ({followUpLogs.length})
            </div>
            {loadingLogs ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>Loading history...</div>
            ) : followUpLogs.length === 0 ? (
              <div style={{ fontSize: '0.82rem', color: 'var(--text-muted)' }}>No follow-up logs recorded yet.</div>
            ) : (
              <div style={{ maxHeight: '160px', overflowY: 'auto', display: 'flex', flexDirection: 'column', gap: '0.45rem' }}>
                {followUpLogs.map((log) => (
                  <div
                    key={log._id}
                    style={{
                      padding: '0.55rem 0.75rem',
                      borderRadius: '8px',
                      backgroundColor: 'var(--bg-muted)',
                      fontSize: '0.8rem',
                      display: 'flex',
                      justifyContent: 'space-between',
                      gap: '0.5rem',
                    }}
                  >
                    <div>
                      <strong>{log.title}</strong> · <span style={{ textTransform: 'capitalize' }}>{log.type}</span> ({log.outcome})
                      {log.outcomeNotes && <div style={{ color: 'var(--text-secondary)', marginTop: '0.15rem' }}>{log.outcomeNotes}</div>}
                    </div>
                    <span style={{ color: 'var(--text-muted)', whiteSpace: 'nowrap', fontSize: '0.74rem' }}>
                      {formatDate(log.scheduledAt || log.createdAt)}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem' }}>
            <button type="button" onClick={() => setFollowUpClient(null)} className="crm-btn crm-btn-secondary">
              {t('cancel')}
            </button>
            <button type="submit" disabled={savingFollowUp} className="crm-btn crm-btn-primary">
              <Check size={16} />
              <span>{savingFollowUp ? 'Saving...' : 'Save Log & Schedule'}</span>
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteClientId)}
        onClose={() => setDeleteClientId(null)}
        onConfirm={handleDeleteClient}
        title="Delete Client"
        message="Are you sure you want to remove this client from the project?"
      />
    </div>
  );
};
