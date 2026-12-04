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
      hair: 'الشعر',
    },
    colorOptionAria: 'لون {{index}}',
    hairColorBarAria: 'لون الشعر',
    hairColorOptionAria: 'لون الشعر {{index}}: {{colorName}}',
    hairStylesAria: 'قصات الشعر',
    hairs: {
      none: 'بدون شعر',
      hair01: 'القصة الكلاسيكية ١',
    },
    hairColors: {
      '00': 'بني داكن',
      '01': 'أسود',
      '02': 'شوكولاتة',
      '03': 'بني',
      '04': 'كستنائي',
      '05': 'بني محمر',
      '06': 'نحاسي',
      '07': 'أشقر ذهبي',
      '08': 'أشقر',
      '09': 'أشقر فاتح',
      '10': 'رمادي',
      '11': 'فضي',
      '12': 'أزرق',
      '13': 'بنفسجي',
      '14': 'وردي',
    },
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
