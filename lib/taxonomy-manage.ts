import type { PickerManage } from '@/components/ui/picker-field';
import { archiveTaxonomyAction, deleteTaxonomyAction, listArchivedTaxonomyAction, restoreTaxonomyAction } from '@/lib/actions/products';

/** Brend / turkum tanlash varag'i uchun boshqaruv (arxivlash, o'chirish, tiklash) */
export function taxonomyManage(kind: 'brand' | 'category'): PickerManage {
  return {
    archive: (id) => archiveTaxonomyAction(kind, id),
    remove: (id) => deleteTaxonomyAction(kind, id),
    listArchived: () => listArchivedTaxonomyAction(kind),
    restore: (id) => restoreTaxonomyAction(kind, id),
  };
}
