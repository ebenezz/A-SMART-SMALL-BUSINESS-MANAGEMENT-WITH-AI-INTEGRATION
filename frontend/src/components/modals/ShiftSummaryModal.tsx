import { translations, type Lang } from "../../i18n";
import { Modal } from "../Modal";
import { ShiftPanel } from "../ShiftPanel";

export function ShiftSummaryModal({ lang, onClose }: { lang: Lang; onClose: () => void }) {
  return (
    <Modal title={translations[lang].myShift} onClose={onClose}>
      <ShiftPanel lang={lang} />
    </Modal>
  );
}
