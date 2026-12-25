import React from 'react';
import { Headphones, Phone, Mail, User, MessageSquare, X, ShieldCheck, FileText } from 'lucide-react';
import { Modal } from './Modal';

interface SupportModalProps {
  isOpen: boolean;
  onClose: () => void;
}

export const SupportModal: React.FC<SupportModalProps> = ({ isOpen, onClose }) => {
  return (
    <Modal
      isOpen={isOpen}
      onClose={onClose}
      title="Support"
      subtitle="Offline contact details"
      maxWidth="md"
    >
      <div className="space-y-3 font-sans text-[#1F1B16]">
        <div className="p-4 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl flex items-center gap-3.5">
          <div className="w-10 h-10 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 flex items-center justify-center shrink-0 text-[#5E554A]">
            <Headphones className="w-5 h-5" strokeWidth={1.5} />
          </div>
          <div>
            <div className="text-[14px] font-medium text-[#1F1B16]">Aryan Rajput</div>
            <p className="text-[12px] text-[#7B7266] mt-0.5">Technical support</p>
          </div>
        </div>

        <div className="space-y-2">
          <div className="p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 text-[#5E554A] flex items-center justify-center shrink-0">
              <Phone className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-[11px] text-[#7B7266]">Phone</div>
              <div className="text-[13px] font-medium text-[#1F1B16] font-mono tabular-nums">+91 9630013483</div>
            </div>
          </div>

          <div className="p-3.5 bg-[#FDFBF7] border border-[#1F1B16]/10 rounded-xl flex items-center gap-3">
            <div className="w-9 h-9 rounded-lg bg-[#F7F4EE] border border-[#1F1B16]/10 text-[#5E554A] flex items-center justify-center shrink-0">
              <Mail className="w-4 h-4" strokeWidth={1.5} />
            </div>
            <div>
              <div className="text-[11px] text-[#7B7266]">Email</div>
              <div className="text-[13px] font-medium text-[#1F1B16] font-mono">infowebrajya@gmail.com</div>
            </div>
          </div>
        </div>
      </div>
    </Modal>
  );
};
