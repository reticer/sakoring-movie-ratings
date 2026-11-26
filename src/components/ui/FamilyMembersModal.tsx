import React, { useState, useEffect, useCallback } from 'react';
import { Users, Trash2, Loader2, Plus, Save, Pencil, AlertTriangle, X } from 'lucide-react';
import { dbService } from '../../services/dbService';
import type { Person } from '../../types';
import { motion } from 'framer-motion';
import { springUp } from '../../utils/animations';
import { useLanguage } from '../../contexts/LanguageContext';
import { Modal } from './Modal';

interface Props {
  isOpen: boolean;
  onClose: () => void;
}

export const FamilyMembersModal: React.FC<Props> = ({ isOpen, onClose }) => {
  const { t } = useLanguage();
  const [people, setPeople] = useState<Person[]>([]);
  const [formData, setFormData] = useState({ name: '' });
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [initialLoading, setInitialLoading] = useState(true);
  const [error, setError] = useState('');
  
  const [editingId, setEditingId] = useState<number | null>(null);
  const [showForm, setShowForm] = useState(false);
  
  const [personToDelete, setPersonToDelete] = useState<Person | null>(null);
  const [showDeleteModal, setShowDeleteModal] = useState(false);

  const resetForm = useCallback(() => {
    setFormData({ name: '' });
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
      setError("Failed to load family members.");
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

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setIsSubmitting(true);
    setError('');
    
    try {
      if (editingId) {
        await dbService.updatePerson(editingId, formData.name);
      } else {
        await dbService.addPerson(formData.name);
      }
      await loadPeople();
      resetForm();
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : "Failed to save person.";
      setError(msg);
    } finally {
      setIsSubmitting(false);
    }
  };

  const handleEdit = (person: Person) => {
    setEditingId(person.id);
    setFormData({ name: person.name });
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
      setPeople(people.filter(p => p.id !== personToDelete.id));
      setShowDeleteModal(false);
      setPersonToDelete(null);
    } catch {
      setError("Failed to delete person.");
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <>
      <Modal
        isOpen={isOpen}
        onClose={onClose}
        maxWidth="4xl"
        ariaLabel={t('people.title')}
      >
        <div className="p-5 border-b border-slate-800 flex justify-between items-center bg-slate-900/50 rounded-t-3xl shrink-0">
          <div className="flex items-center gap-3">
            <div className="w-8 h-8 rounded-full bg-pink-500/20 flex items-center justify-center text-pink-500">
              <Users size={16} />
            </div>
            <h2 className="text-lg font-bold text-white">{t('people.title')}</h2>
          </div>
          <button 
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-full bg-slate-800 text-slate-400 flex items-center justify-center hover:bg-slate-700 hover:text-white transition-all duration-200 ease-out active:scale-90"
          >
            <X size={18} />
          </button>
        </div>
        
        <div className="p-6 overflow-y-auto flex-1">
          {!showForm && (
            <div className="flex justify-between items-center mb-6">
              <p className="text-slate-400 font-medium">{t('people.desc')}</p>
              <button
                type="button"
                onClick={() => setShowForm(true)}
                className="flex items-center gap-2 bg-gradient-to-br from-red-500 to-red-700 hover:from-red-400 hover:to-red-600 text-white px-5 py-2.5 rounded-xl font-bold transition-all active:scale-95 shadow-lg text-sm"
              >
                <Plus size={18} /> {t('people.add_member')}
              </button>
            </div>
          )}

          {error && (
            <div className="mb-6 p-4 bg-red-500/10 border border-red-500/20 rounded-xl text-red-400 text-sm font-medium">
              {error}
            </div>
          )}

          {/* Form */}
          {showForm && (
            <motion.form 
              variants={springUp}
              initial="hidden"
              animate="visible"
              onSubmit={handleSubmit} 
              className="mb-8 p-5 bg-slate-800/40 rounded-2xl border border-slate-700/50"
            >
              <h3 className="text-md font-bold text-white mb-4">
                {editingId ? t('people.edit_member') : t('people.add_new_member')}
              </h3>
              
              <div className="flex flex-col sm:flex-row gap-3">
                <input
                  type="text"
                  required
                  placeholder={t('people.name_placeholder')}
                  value={formData.name}
                  onChange={(e) => setFormData({ ...formData, name: e.target.value })}
                  className="flex-1 bg-slate-900 border border-slate-700 rounded-xl px-4 py-2.5 text-white placeholder-slate-500 focus:outline-none focus:border-red-500 text-sm font-medium"
                />
                
                <div className="flex gap-2">
                  <button
                    type="submit"
                    disabled={isSubmitting}
                    className="flex-1 sm:flex-none flex items-center justify-center gap-2 bg-gradient-to-br from-red-500 to-red-700 hover:from-red-400 hover:to-red-600 text-white px-5 py-2.5 rounded-xl font-bold transition-all active:scale-95 shadow-lg disabled:opacity-50 text-sm"
                  >
                    {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : <Save size={16} />}
                    {t('common.save')}
                  </button>
                  <button
                    type="button"
                    onClick={resetForm}
                    disabled={isSubmitting}
                    className="bg-slate-700 hover:bg-slate-600 text-white px-4 py-2.5 rounded-xl font-bold transition-all active:scale-95 text-sm"
                  >
                    {t('common.cancel')}
                  </button>
                </div>
              </div>
            </motion.form>
          )}

          {/* List */}
          {initialLoading ? (
            <div className="flex justify-center p-8">
              <Loader2 className="animate-spin text-red-500" size={32} />
            </div>
          ) : people.length === 0 ? (
            <div className="text-center py-12 text-slate-500 font-medium">
              {t('people.no_members')}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {people.map((person) => (
                <div 
                  key={person.id}
                  className="flex items-center justify-between p-4 bg-slate-800/40 rounded-xl border border-slate-700/40 hover:border-slate-600/60 transition-colors"
                >
                  <div className="flex items-center gap-3">
                    <div className="w-10 h-10 rounded-full bg-slate-700 flex items-center justify-center font-bold text-white text-sm">
                      {person.name.charAt(0).toUpperCase()}
                    </div>
                    <span className="font-bold text-white text-sm">{person.name}</span>
                  </div>
                  
                  <div className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => handleEdit(person)}
                      className="p-2 text-slate-400 hover:text-white hover:bg-slate-700 rounded-lg transition-colors"
                      title="Edit"
                    >
                      <Pencil size={16} />
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteClick(person)}
                      className="p-2 text-slate-400 hover:text-red-400 hover:bg-red-500/10 rounded-lg transition-colors"
                      title="Delete"
                    >
                      <Trash2 size={16} />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </Modal>
      
      {/* Delete Confirmation inside a stacked Modal */}
      <Modal
        isOpen={showDeleteModal && !!personToDelete}
        onClose={() => setShowDeleteModal(false)}
        maxWidth="sm"
        disableClose={isSubmitting}
        ariaLabel={t('movie_detail.confirm_delete')}
      >
        <div className="p-6">
          <div className="w-14 h-14 bg-red-500/10 text-red-500 rounded-full flex items-center justify-center mx-auto mb-4">
            <AlertTriangle size={28} />
          </div>
          <h3 className="text-xl font-black text-white text-center mb-2">{t('movie_detail.confirm_delete')}</h3>
          <p className="text-slate-400 text-center mb-6 font-medium text-sm">
            {t('people.confirm_delete')}
          </p>
          
          <div className="flex gap-3">
            <button 
              type="button"
              onClick={() => setShowDeleteModal(false)}
              disabled={isSubmitting}
              className="flex-1 py-2.5 bg-slate-800 hover:bg-slate-700 text-white font-bold rounded-xl transition-colors text-sm"
            >
              {t('common.cancel')}
            </button>
            <button 
              type="button"
              onClick={confirmDelete}
              disabled={isSubmitting}
              className="flex-1 flex items-center justify-center gap-2 py-2.5 bg-red-600 hover:bg-red-500 text-white font-bold rounded-xl transition-colors disabled:opacity-50 text-sm"
            >
              {isSubmitting ? <Loader2 size={16} className="animate-spin" /> : null}
              {t('movie_detail.confirm')}
            </button>
          </div>
        </div>
      </Modal>
    </>
  );
};
