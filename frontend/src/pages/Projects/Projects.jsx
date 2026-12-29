import React, { useState, useEffect, useCallback, useRef } from 'react';
import {
  Briefcase,
  Plus,
  Search,
  Edit,
  Trash2,
  ArrowRight,
  Users,
  Sliders,
  Calendar,
} from 'lucide-react';
import { projectsApi } from '../../api/endpoints';
import { useLanguage } from '../../context/LanguageContext';
import { useToast } from '../../context/ToastContext';
import { StatusBadge, PriorityBadge } from '../../components/common/Badge';
import { Modal } from '../../components/common/Modal';
import { ConfirmDialog } from '../../components/common/ConfirmDialog';
import { CardGridSkeleton } from '../../components/common/Skeleton';
import { EmptyState } from '../../components/common/EmptyState';
import { ProjectWorkspace } from './ProjectWorkspace';

const INITIAL_PROJECT_FORM = {
  projectName: '',
  projectCode: '',
  description: '',
  category: 'software',
  status: 'planning',
  priority: 'medium',
  startDate: '',
  deadline: '',
};

export const Projects = ({ isOpenNewModal, onCloseNewModal, initialSelectedProjectId, onClearInitialProject }) => {
  const { t, formatDate } = useLanguage();
  const toast = useToast();

  const [projects, setProjects] = useState([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('');

  const [activeProject, setActiveProject] = useState(null);
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [editingProject, setEditingProject] = useState(null);
  const [formData, setFormData] = useState(INITIAL_PROJECT_FORM);
  const [saving, setSaving] = useState(false);
  const [deleteTargetId, setDeleteTargetId] = useState(null);

  const onClearInitialProjectRef = useRef(onClearInitialProject);
  onClearInitialProjectRef.current = onClearInitialProject;
  const toastRef = useRef(toast);
  toastRef.current = toast;

  const fetchProjects = useCallback(async () => {
    try {
      setLoading(true);
      const res = await projectsApi.getAll({ limit: 100 });
      if (res.success) {
        const list = res.data || [];
        setProjects(list);
        if (initialSelectedProjectId) {
          const match = list.find((p) => p._id === initialSelectedProjectId);
          if (match) setActiveProject(match);
          onClearInitialProjectRef.current?.();
        }
      }
    } catch (err) {
      toastRef.current.error(err.message || 'Failed to load projects');
    } finally {
      setLoading(false);
    }
  }, [initialSelectedProjectId]);

  useEffect(() => {
    fetchProjects();
  }, [fetchProjects]);

  useEffect(() => {
    if (isOpenNewModal) {
      setEditingProject(null);
      setFormData({
        ...INITIAL_PROJECT_FORM,
        projectCode: `PRJ-${Math.floor(100 + Math.random() * 900)}`,
      });
      setIsModalOpen(true);
      onCloseNewModal?.();
    }
  }, [isOpenNewModal, onCloseNewModal]);

  const openCreateModal = () => {
    setEditingProject(null);
    setFormData({
      ...INITIAL_PROJECT_FORM,
      projectCode: `PRJ-${Math.floor(100 + Math.random() * 900)}`,
    });
    setIsModalOpen(true);
  };

  const openEditModal = (e, project) => {
    e.stopPropagation();
    setEditingProject(project);
    setFormData({
      projectName: project.projectName || '',
      projectCode: project.projectCode || '',
      description: project.description || '',
      category: project.category || 'software',
      status: project.status || 'planning',
      priority: project.priority || 'medium',
      startDate: project.startDate ? String(project.startDate).slice(0, 10) : '',
      deadline: project.deadline ? String(project.deadline).slice(0, 10) : '',
    });
    setIsModalOpen(true);
  };

  const handleSaveProject = async (e) => {
    e.preventDefault();
    setSaving(true);
    try {
      const payload = {
        ...formData,
        projectName: formData.projectName.trim(),
        projectCode: formData.projectCode.trim().toUpperCase(),
      };
      if (!payload.startDate) delete payload.startDate;
      if (!payload.deadline) delete payload.deadline;

      if (editingProject) {
        const res = await projectsApi.update(editingProject._id, payload);
        if (res.success) {
          toast.success(t('savedSuccessfully'));
          setIsModalOpen(false);
          fetchProjects();
        }
      } else {
        const res = await projectsApi.create(payload);
        if (res.success && res.data) {
          toast.success('Project created! Add clients and customize stages inside.');
          setIsModalOpen(false);
          await fetchProjects();
          setActiveProject(res.data);
        }
      }
    } catch (err) {
      toast.error(err.message || 'Failed to save project');
    } finally {
      setSaving(false);
    }
  };

  const handleDeleteProject = async () => {
    if (!deleteTargetId) return;
    try {
      await projectsApi.delete(deleteTargetId);
      toast.success(t('deletedSuccessfully'));
      setDeleteTargetId(null);
      fetchProjects();
    } catch (err) {
      toast.error(err.message || 'Failed to delete project');
    }
  };

  if (activeProject) {
    return (
      <ProjectWorkspace
        project={activeProject}
        onBack={() => {
          setActiveProject(null);
          fetchProjects();
        }}
        onProjectUpdated={(updated) => {
          setProjects((prev) => prev.map((p) => (p._id === updated._id ? updated : p)));
        }}
      />
    );
  }

  const filteredProjects = projects.filter((p) => {
    if (statusFilter && p.status !== statusFilter) return false;
    if (search.trim()) {
      const q = search.trim().toLowerCase();
      return (
        p.projectName?.toLowerCase().includes(q) ||
        p.projectCode?.toLowerCase().includes(q) ||
        p.description?.toLowerCase().includes(q)
      );
    }
    return true;
  });

  return (
    <div style={{ padding: '1.5rem', maxWidth: '1400px', margin: '0 auto' }}>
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
            {t('projects')}
          </h1>
          <p style={{ margin: '0.25rem 0 0 0', fontSize: '0.88rem', color: 'var(--text-secondary)' }}>
            Open a project to manage its clients, custom pipeline stages, and custom fields.
          </p>
        </div>
        <button type="button" onClick={openCreateModal} className="crm-btn crm-btn-primary">
          <Plus size={17} />
          <span>New Project</span>
        </button>
      </div>

      <div
        className="crm-card"
        style={{
          padding: '0.9rem 1rem',
          marginBottom: '1.25rem',
          display: 'flex',
          flexWrap: 'wrap',
          gap: '0.75rem',
          alignItems: 'center',
        }}
      >
        <div style={{ position: 'relative', flex: 1, minWidth: '220px', maxWidth: '380px' }}>
          <Search
            size={16}
            style={{ position: 'absolute', left: '0.75rem', top: '50%', transform: 'translateY(-50%)', color: 'var(--text-muted)' }}
          />
          <input
            type="text"
            value={search}
            onChange={(e) => setSearch(e.target.value)}
            placeholder="Search projects by name or code..."
            className="crm-input"
            style={{ paddingLeft: '2.2rem' }}
          />
        </div>
        <select
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
          className="crm-input"
          style={{ width: 'auto', minWidth: '160px' }}
        >
          <option value="">All Statuses</option>
          <option value="planning">Planning</option>
          <option value="in_progress">In Progress</option>
          <option value="on_hold">On Hold</option>
          <option value="completed">Completed</option>
        </select>
      </div>

      {loading ? (
        <CardGridSkeleton count={6} />
      ) : filteredProjects.length === 0 ? (
        <EmptyState
          icon={Briefcase}
          title="No projects yet"
          description="Create your first project, then add clients and customize stages & field datatypes for it."
          action={
            <button type="button" onClick={openCreateModal} className="crm-btn crm-btn-primary">
              <Plus size={16} /> New Project
            </button>
          }
        />
      ) : (
        <div
          style={{
            display: 'grid',
            gridTemplateColumns: 'repeat(auto-fill, minmax(320px, 1fr))',
            gap: '1.1rem',
          }}
        >
          {filteredProjects.map((project) => {
            const clientCount = Array.isArray(project.clients) ? project.clients.length : project.client ? 1 : 0;
            const stageCount = Array.isArray(project.clientStages) ? project.clientStages.length : 0;
            const fieldCount = Array.isArray(project.customFields) ? project.customFields.length : 0;

            return (
              <div
                key={project._id}
                onClick={() => setActiveProject(project)}
                className="crm-card"
                style={{
                  padding: '1.25rem',
                  cursor: 'pointer',
                  display: 'flex',
                  flexDirection: 'column',
                  justifyContent: 'space-between',
                  gap: '1rem',
                }}
              >
                <div>
                  <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'flex-start', gap: '0.5rem' }}>
                    <div>
                      <span
                        style={{
                          fontSize: '0.7rem',
                          fontWeight: 700,
                          padding: '0.18rem 0.5rem',
                          borderRadius: '6px',
                          backgroundColor: 'var(--bg-muted)',
                          color: 'var(--text-secondary)',
                        }}
                      >
                        {project.projectCode}
                      </span>
                      <h3 style={{ margin: '0.45rem 0 0.25rem 0', fontSize: '1.08rem', fontWeight: 700 }}>
                        {project.projectName}
                      </h3>
                    </div>
                    <div style={{ display: 'flex', gap: '0.2rem' }}>
                      <button
                        type="button"
                        onClick={(e) => openEditModal(e, project)}
                        className="crm-btn crm-btn-ghost crm-btn-icon"
                        title="Edit project"
                      >
                        <Edit size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={(e) => {
                          e.stopPropagation();
                          setDeleteTargetId(project._id);
                        }}
                        className="crm-btn crm-btn-ghost crm-btn-icon"
                        style={{ color: 'var(--danger)' }}
                        title="Delete project"
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>

                  {project.description && (
                    <p
                      style={{
                        margin: '0.35rem 0 0.75rem 0',
                        fontSize: '0.83rem',
                        color: 'var(--text-secondary)',
                        display: '-webkit-box',
                        WebkitLineClamp: 2,
                        WebkitBoxOrient: 'vertical',
                        overflow: 'hidden',
                      }}
                    >
                      {project.description}
                    </p>
                  )}

                  <div style={{ display: 'flex', gap: '0.45rem', flexWrap: 'wrap', marginTop: '0.5rem' }}>
                    <StatusBadge status={project.status} />
                    <PriorityBadge priority={project.priority} />
                  </div>
                </div>

                <div
                  style={{
                    borderTop: '1px solid var(--border-color)',
                    paddingTop: '0.85rem',
                    display: 'flex',
                    justifyContent: 'space-between',
                    alignItems: 'center',
                    fontSize: '0.8rem',
                    color: 'var(--text-muted)',
                  }}
                >
                  <div style={{ display: 'flex', gap: '0.85rem', alignItems: 'center' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Users size={14} /> {clientCount} clients
                    </span>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '0.3rem' }}>
                      <Sliders size={14} /> {stageCount} stages · {fieldCount} fields
                    </span>
                  </div>
                  <span style={{ display: 'flex', alignItems: 'center', gap: '0.25rem', color: 'var(--primary)', fontWeight: 600 }}>
                    Open <ArrowRight size={14} />
                  </span>
                </div>

                {project.deadline && (
                  <div style={{ fontSize: '0.75rem', color: 'var(--text-muted)', display: 'flex', alignItems: 'center', gap: '0.35rem' }}>
                    <Calendar size={13} /> Deadline: {formatDate(project.deadline)}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      <Modal
        isOpen={isModalOpen}
        onClose={() => setIsModalOpen(false)}
        title={editingProject ? 'Edit Project' : 'Create New Project'}
      >
        <form onSubmit={handleSaveProject} style={{ display: 'flex', flexDirection: 'column', gap: '0.95rem' }}>
          <div className="crm-form-grid">
            <div>
              <label className="crm-label">Project Name *</label>
              <input
                type="text"
                required
                value={formData.projectName}
                onChange={(e) => setFormData({ ...formData, projectName: e.target.value })}
                placeholder="e.g. Enterprise SaaS Rollout"
                className="crm-input"
              />
            </div>
            <div>
              <label className="crm-label">Project Code *</label>
              <input
                type="text"
                required
                value={formData.projectCode}
                onChange={(e) => setFormData({ ...formData, projectCode: e.target.value.toUpperCase() })}
                placeholder="e.g. PRJ-101"
                className="crm-input"
              />
            </div>
          </div>

          <div>
            <label className="crm-label">Description</label>
            <textarea
              rows={3}
              value={formData.description}
              onChange={(e) => setFormData({ ...formData, description: e.target.value })}
              placeholder="What is this project about?"
              className="crm-input"
            />
          </div>

          <div className="crm-form-grid">
            <div>
              <label className="crm-label">Status</label>
              <select
                value={formData.status}
                onChange={(e) => setFormData({ ...formData, status: e.target.value })}
                className="crm-input"
              >
                <option value="planning">Planning</option>
                <option value="in_progress">In Progress</option>
                <option value="on_hold">On Hold</option>
                <option value="completed">Completed</option>
              </select>
            </div>
            <div>
              <label className="crm-label">Priority</label>
              <select
                value={formData.priority}
                onChange={(e) => setFormData({ ...formData, priority: e.target.value })}
                className="crm-input"
              >
                <option value="low">Low</option>
                <option value="medium">Medium</option>
                <option value="high">High</option>
                <option value="urgent">Urgent</option>
              </select>
            </div>
          </div>

          <div className="crm-form-grid">
            <div>
              <label className="crm-label">Start Date</label>
              <input
                type="date"
                value={formData.startDate}
                onChange={(e) => setFormData({ ...formData, startDate: e.target.value })}
                className="crm-input"
              />
            </div>
            <div>
              <label className="crm-label">Deadline</label>
              <input
                type="date"
                value={formData.deadline}
                onChange={(e) => setFormData({ ...formData, deadline: e.target.value })}
                className="crm-input"
              />
            </div>
          </div>

          <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '0.6rem', marginTop: '0.35rem' }}>
            <button type="button" onClick={() => setIsModalOpen(false)} className="crm-btn crm-btn-secondary">
              {t('cancel')}
            </button>
            <button type="submit" disabled={saving} className="crm-btn crm-btn-primary">
              {saving ? 'Saving...' : editingProject ? 'Save Project' : 'Create Project'}
            </button>
          </div>
        </form>
      </Modal>

      <ConfirmDialog
        isOpen={Boolean(deleteTargetId)}
        onClose={() => setDeleteTargetId(null)}
        onConfirm={handleDeleteProject}
        title="Delete Project"
        message="Are you sure you want to delete this project?"
      />
    </div>
  );
};
