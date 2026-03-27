"use client";

import { useState, useEffect, useCallback } from "react";
import { useAuth } from "@/hooks/useAuth";
import {
  getTemplates,
  addTemplate,
  updateTemplate,
  deleteTemplate,
} from "@/lib/firestore";
import type { Template } from "@/types";
import toast from "react-hot-toast";

export default function TemplatesPage() {
  const { profile } = useAuth();
  const [templates, setTemplates] = useState<Template[]>([]);
  const [loading, setLoading] = useState(true);
  const [showAddModal, setShowAddModal] = useState(false);
  const [editTarget, setEditTarget] = useState<Template | null>(null);
  const [form, setForm] = useState({ title: "", body: "" });

  const orgId = profile?.organizationId || "";

  const fetchTemplates = useCallback(async () => {
    if (!orgId) return;
    setLoading(true);
    try {
      const data = await getTemplates(orgId);
      setTemplates(data);
    } catch (err) {
      toast.error("Failed to load templates");
    } finally {
      setLoading(false);
    }
  }, [orgId]);

  useEffect(() => {
    fetchTemplates();
  }, [fetchTemplates]);

  const handleAdd = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId) return;
    try {
      await addTemplate(orgId, form);
      setShowAddModal(false);
      setForm({ title: "", body: "" });
      fetchTemplates();
      toast.success("Template created!");
    } catch (err) {
      toast.error("Failed to create template");
    }
  };

  const handleEdit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!orgId || !editTarget) return;
    try {
      await updateTemplate(orgId, editTarget.id, form);
      setEditTarget(null);
      setForm({ title: "", body: "" });
      fetchTemplates();
      toast.success("Template updated!");
    } catch (err) {
      toast.error("Failed to update template");
    }
  };

  const handleDelete = async (template: Template) => {
    if (!confirm(`Delete "${template.title}"?`)) return;
    try {
      await deleteTemplate(orgId, template.id);
      fetchTemplates();
      toast.success("Template deleted");
    } catch (err) {
      toast.error("Failed to delete template");
    }
  };

  const openEdit = (template: Template) => {
    setEditTarget(template);
    setForm({ title: template.title, body: template.body });
  };

  return (
    <div>
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 mb-6">
        <div>
          <h1 className="text-2xl font-bold text-gray-900">Templates</h1>
          <p className="text-sm text-gray-500 mt-1">
            Save messages you send often
          </p>
        </div>
        <button
          onClick={() => {
            setShowAddModal(true);
            setForm({ title: "", body: "" });
          }}
          className="bg-brand-600 text-white px-4 py-2.5 rounded-lg text-sm font-medium hover:bg-brand-700 transition"
        >
          + New Template
        </button>
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-brand-600" />
        </div>
      ) : templates.length === 0 ? (
        <div className="text-center py-12 text-gray-400">
          No templates yet. Create one to speed up your messaging!
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2">
          {templates.map((t) => (
            <div
              key={t.id}
              className="bg-white rounded-xl border border-gray-200 p-4"
            >
              <div className="flex items-start justify-between">
                <h3 className="font-semibold text-gray-900 text-sm">
                  {t.title}
                </h3>
                <div className="flex gap-1">
                  <button
                    onClick={() => openEdit(t)}
                    className="text-xs text-gray-400 hover:text-gray-600 px-2 py-1"
                  >
                    Edit
                  </button>
                  <button
                    onClick={() => handleDelete(t)}
                    className="text-xs text-gray-400 hover:text-red-500 px-2 py-1"
                  >
                    Delete
                  </button>
                </div>
              </div>
              <p className="text-sm text-gray-500 mt-2 bg-gray-50 rounded-lg p-3">
                {t.body}
              </p>
            </div>
          ))}
        </div>
      )}

      {/* Add / Edit Modal */}
      {(showAddModal || editTarget) && (
        <div className="fixed inset-0 bg-black/40 flex items-center justify-center z-50 p-4">
          <div className="bg-white rounded-xl w-full max-w-md p-6">
            <h2 className="text-lg font-bold mb-4">
              {editTarget ? "Edit Template" : "New Template"}
            </h2>
            <form
              onSubmit={editTarget ? handleEdit : handleAdd}
              className="space-y-4"
            >
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Title
                </label>
                <input
                  type="text"
                  required
                  value={form.title}
                  onChange={(e) => setForm({ ...form, title: e.target.value })}
                  className="w-full px-4 py-2.5 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none"
                  placeholder="e.g. Friendly check-in"
                />
              </div>
              <div>
                <label className="block text-sm font-medium text-gray-700 mb-1">
                  Message
                </label>
                <textarea
                  rows={4}
                  required
                  value={form.body}
                  onChange={(e) => setForm({ ...form, body: e.target.value })}
                  className="w-full px-4 py-3 border border-gray-300 rounded-lg focus:ring-2 focus:ring-brand-500 focus:border-transparent outline-none resize-none"
                  placeholder="Hi {name}, hope you're doing well! We'd love to see you back at the studio."
                />
                <p className="text-xs text-gray-400 mt-1">
                  {form.body.length}/160 characters
                </p>
              </div>
              <div className="flex gap-3 pt-2">
                <button
                  type="button"
                  onClick={() => {
                    setShowAddModal(false);
                    setEditTarget(null);
                    setForm({ title: "", body: "" });
                  }}
                  className="flex-1 bg-gray-100 text-gray-700 py-2.5 rounded-lg font-medium hover:bg-gray-200 transition"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="flex-1 bg-brand-600 text-white py-2.5 rounded-lg font-medium hover:bg-brand-700 transition"
                >
                  {editTarget ? "Save Changes" : "Create Template"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
}
