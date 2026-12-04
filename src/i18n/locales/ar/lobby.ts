import type { enLobby } from '../en/lobby';
import type { DeepLocaleSchema } from '../../types';

export const arLobby = {
  home: {
    nicknameLabel: 'الاسم المستعار',
    nicknamePlaceholder: 'أدخل اسمك...',
    roomsButton: 'الغرف',
    emojisButton: 'الإيموجيات',
  },
  avatarCarousel: {
    prevAria: 'الأفاتار السابق',
    nextAria: 'الأفاتار التالي',
    openGridAria: 'اختر أفاتار من القائمة',
    openCustomizerAria: 'تخصيص ألوان الأفاتار',
  },
  avatarGrid: {
    title: 'اختر أفاتار',
    addCustomEmoji: 'أضف إيموجي مخصص',
    selectAvatar: 'اختر الأفاتار {{emoji}}',
  },
  customizer: {
    title: 'تخصيص الأفاتار',
    backAria: 'العودة إلى الرئيسية',
    applyButton: 'اعتماد الأفاتار',
    tabs: {
      background: 'الخلفية',
      shirt: 'القميص',
      skin: 'البشرة',
    },
    colorOptionAria: 'لون {{index}}',
  },
  rooms: {
    backAria: 'العودة إلى الرئيسية',
    newRoom: 'غرفة جديدة',
    newRoomUnavailable: 'هذه الميزة غير متوفرة بعد',
  },
  roomInfo: {
    play: 'العب',
    players: 'اللاعبون',
    theme: 'الموضوع',
    toWin: 'للفوز',
    open: 'مفتوح',
    points: '{{count}} نقطة',
  },
} satisfies DeepLocaleSchema<typeof enLobby>;
