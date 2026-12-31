import React, { useState, useEffect, useCallback } from 'react';
import { Trash2, Loader2, Plus, Pencil, Check } from 'lucide-react';
import { dbService } from '../../services/dbService';
import type { Person } from '../../types';
import { useLanguage } from '../../contexts/LanguageContext';
import { useApp } from '../../contexts/AppContext';
import { MEMBER_COLOR_PALETTE, getNextMemberColor, getPersonColor } from '../../utils/colors';
import { Modal } from './Modal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const FamilyMembersModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const { t, language } = useLanguage();
  const { refreshPeople, refreshData } = useApp();
  const [people, setPeople] = useState<Person[]>([]);
  const [formData, setFormData] = useState({ name: '', color: MEMBER_COLOR_PALETTE[0].hex });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');

  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);

  const [personToDelete, setPersonToDelete] = useState<Person | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const resetForm = useCallback(() => {
    setFormData({ name: '', color: MEMBER_COLOR_PALETTE[0].hex });
    setEditingId(null);
    setShowForm(false);
    setError('');
  }, []);

  const loadPeople = useCallback(async () => {
    try {
      setInitialLoading(true);
      const data = await dbService.getPeople();
      setPeople(data || []);
    } catch {
      setError('Failed to load family members.');
    } finally {
      setInitialLoading(false);
    }
  }, []);

  useEffect(() => {
    if (isOpen) {
      loadPeople();
    } else {
      resetForm();
    }
  }, [isOpen, loadPeople, resetForm]);

  const openAddForm = () => {
    const usedColors = people.map((p, idx) => getPersonColor(p, idx));
    const nextColor = getNextMemberColor(usedColors);
    setEditingId(null);
    setFormData({ name: '', color: nextColor });
    setShowForm(true);
    setError('');
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.name.trim()) return;
    setIsSubmitting(true);
    setError('');

    try {
      if (editingId) {
        await dbService.updatePerson(editingId, formData.name.trim(), formData.color);
      } else {
        await dbService.addPerson(formData.name.trim(), formData.color);
      }
      await loadPeople();
      await refreshPeople();
      await refreshData();
      resetForm();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Failed to save person.';
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (person: Person, index: number) => {
    setEditingId(person.id);
    setFormData({ name: person.name, color: getPersonColor(person, index) });
    setShowForm(true);
  };

  const handleDeleteClick = (person: Person) => {
    setPersonToDelete(person);
    setShowDeleteModal(true);
  };

  const confirmDelete = async () => {
    if (!personToDelete) return;
    setIsSubmitting(true);
    try {
      await dbService.deletePerson(personToDelete.id);
      setPeople(people.filter((p) => p.id !== personToDelete.id));
      await refreshPeople();
      await refreshData();
      setShowDeleteModal(false);
      setPersonToDelete(null);
    } catch {
      setError('Failed to delete person.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        maxWidth="lg"
        title={t('people.title')}
        subtitle={t('people.desc')}
      >
        <div className="px-5 pb-5 pt-3 overflow-y-auto flex-1 max-h-[68vh] space-y-4">
          {error && (
            <p className="px-3.5 py-2.5 bg-red-500/10 rounded-xl text-red-400 text-xs font-medium">
              {error}
            </p>
          )}

          {/* Add/Edit Inline Form */}
          {showForm ? (
            <form onSubmit={handleSubmit} className="p-4 bg-white/[0.04] rounded-2xl space-y-4">
              <p className="text-xs font-semibold text-slate-400">
                {editingId ? t('people.edit_member') : t('people.add_new_member')}
              </p>

              <input
                type="text"
                required
                autoFocus
                placeholder={t('people.name_placeholder')}
                value={formData.name}
                onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                className="w-full bg-white/[0.06] rounded-xl px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:ring-1 focus:ring-white/25 text-sm font-medium"
              />

              <div>
                <p className="text-xs text-slate-400 mb-2.5">{t('people.color_label')}</p>
                <div className="flex flex-wrap gap-2.5">
                  {MEMBER_COLOR_PALETTE.map((swatch) => {
                    const isSelected = formData.color.toLowerCase() === swatch.hex.toLowerCase();
                    return (
                      <button
                        key={swatch.hex}
                        type="button"
                        onClick={() => setFormData({ ...formData, color: swatch.hex })}
                        title={language === 'th' ? swatch.labelTh : swatch.labelEn}
                        className={`w-7 h-7 rounded-full flex items-center justify-center transition-transform active:scale-90 ${
                          isSelected ? 'ring-2 ring-white ring-offset-2 ring-offset-slate-900 scale-110' : 'opacity-80 hover:opacity-100'
                        }`}
                        style={{ backgroundColor: swatch.hex }}
                      >
                        {isSelected && <Check size={13} className="text-white" strokeWidth={3} />}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="flex justify-end gap-2 pt-1">
                <button
                  type="button"
                  onClick={resetForm}
                  disabled={isSubmitting}
                  className="px-4 py-2 bg-white/[0.08] hover:bg-white/[0.14] text-slate-200 rounded-full font-semibold text-xs transition-colors"
                >
                  {t('common.cancel')}
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting}
                  className="flex items-center gap-1.5 bg-red-600 hover:bg-red-500 text-white px-5 py-2 rounded-full font-semibold text-xs transition-colors disabled:opacity-50"
                >
                  {isSubmitting && <Loader2 size={13} className="animate-spin" />}
                  {t('common.save')}
                </button>
              </div>
            </form>
          ) : (
            <button
              type="button"
              onClick={openAddForm}
              className="w-full py-2.5 px-4 rounded-full bg-red-600 hover:bg-red-500 text-white font-semibold text-sm flex items-center justify-center gap-1.5 transition-colors active:scale-[0.98]"
            >
              <Plus size={16} strokeWidth={2.5} />
              {t('people.add_member')}
            </button>
          )}

          {/* Clean Hairline Member List */}
          {initialLoading ? (
            <div className="flex justify-center py-10">
              <Loader2 className="animate-spin text-slate-500" size={24} />
            </div>
          ) : people.length === 0 ? (
            <p className="text-center py-10 text-slate-500 text-sm">
              {t('people.no_members')}
            </p>
          ) : (
            <div className="divide-y divide-white/[0.06]">
              {people.map((person, index) => {
                const color = getPersonColor(person, index);
                return (
                  <div
                    key={person.id}
                    className="flex items-center gap-3.5 py-3"
                  >
                    <span
                      className="w-3 h-3 rounded-full shrink-0"
                      style={{ backgroundColor: color }}
                    />
                    <span className="flex-1 font-medium text-white text-sm truncate">
                      {person.name}
                    </span>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => handleEdit(person, index)}
                        className="p-2 text-slate-500 hover:text-white rounded-full hover:bg-white/[0.06] transition-colors"
                        title={t('people.edit')}
                      >
                        <Pencil size={15} />
                      </button>
                      <button
                        type="button"
                        onClick={() => handleDeleteClick(person)}
                        className="p-2 text-slate-500 hover:text-red-400 rounded-full hover:bg-white/[0.06] transition-colors"
                        title={t('people.delete')}
                      >
                        <Trash2 size={15} />
                      </button>
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </Modal>

      {/* Minimal Delete Confirmation Modal */}
      <Modal
        isOpen={showDeleteModal && !!personToDelete}
        onClose={() => setShowDeleteModal(false)}
        maxWidth="sm"
        disableClose={isSubmitting}
        ariaLabel={t('movie_detail.confirm_delete')}
      >
        <div className="p-6 text-center">
          <h3 className="text-lg font-bold text-white mb-2">{t('movie_detail.confirm_delete')}</h3>
          <p className="text-slate-400 mb-6 text-sm leading-relaxed">
            {t('people.confirm_delete')}
          </p>

          <div className="flex gap-2.5">
            <button
              type="button"
              onClick={() => setShowDeleteModal(false)}
              disabled={isSubmitting}
              className="flex-1 py-2.5 bg-white/[0.08] hover:bg-white/[0.14] text-white font-semibold rounded-full transition-colors text-sm"
            >
              {t('common.cancel')}
            </button>
            <button
              type="button"
              onClick={confirmDelete}
              disabled={isSubmitting}
              className="flex-1 flex items-center justify-center gap-1.5 py-2.5 bg-red-600 hover:bg-red-500 text-white font-semibold rounded-full transition-colors disabled:opacity-50 text-sm"
            >
              {isSubmitting && <Loader2 size={14} className="animate-spin" />}
              {t('movie_detail.confirm')}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
};
