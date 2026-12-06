import Swal from 'sweetalert2';

/**
 * অ্যাডমিন প্যানেলের কনফার্মেশন ডায়ালগ (SweetAlert2) ও টোস্ট।
 * স্টাইল: src/index.css এর ".mds-swal-*" ক্লাস। টেক্সট সবসময় `text` (plain) — HTML নয় — তাই
 * সার্ভিসের নামে HTML থাকলেও ইনজেকশন হয় না।
 */
const dialogClasses = {
  container: 'mds-swal-container',
  popup: 'mds-swal-popup',
  title: 'mds-swal-title',
  htmlContainer: 'mds-swal-text',
  actions: 'mds-swal-actions',
  confirmButton: 'mds-swal-confirm',
  cancelButton: 'mds-swal-cancel',
};

export async function confirmDanger(options: {
  title: string;
  text: string;
  confirmText?: string;
  cancelText?: string;
}): Promise<boolean> {
  const result = await Swal.fire({
    icon: 'warning',
    title: options.title,
    text: options.text,
    showCancelButton: true,
    confirmButtonText: options.confirmText ?? 'হ্যাঁ, ডিলিট করুন',
    cancelButtonText: options.cancelText ?? 'বাতিল',
    reverseButtons: true,
    focusCancel: true, // ভুলে Enter চাপলেও ডিলিট না হয়
    buttonsStyling: false,
    returnFocus: true,
    customClass: dialogClasses,
  });
  return result.isConfirmed;
}

const Toast = Swal.mixin({
  toast: true,
  position: 'top-end',
  showConfirmButton: false,
  showCloseButton: true,
  timerProgressBar: true,
  customClass: { container: 'mds-toast-container', popup: 'mds-toast', title: 'mds-toast-title' },
  didOpen: (toast) => {
    toast.addEventListener('mouseenter', Swal.stopTimer);
    toast.addEventListener('mouseleave', Swal.resumeTimer);
  },
});

export const toastSuccess = (title: string) => Toast.fire({ icon: 'success', title, timer: 3500 });
export const toastInfo = (title: string) => Toast.fire({ icon: 'info', title, timer: 5500 });
export const toastError = (title: string) => Toast.fire({ icon: 'error', title, timer: 6000 });
