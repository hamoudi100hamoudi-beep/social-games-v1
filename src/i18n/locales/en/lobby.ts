export const enLobby = {
  home: {
    nicknameLabel: 'NICKNAME',
    nicknamePlaceholder: 'Enter your name...',
    roomsButton: 'ROOMS',
    emojisButton: 'Emojis',
  },
  avatarCarousel: {
    prevAria: 'Previous avatar',
    nextAria: 'Next avatar',
    openGridAria: 'Choose avatar from gallery',
    openCustomizerAria: 'Customize avatar colors',
  },
  avatarGrid: {
    title: 'Choose an Avatar',
    addCustomEmoji: 'Add custom emoji',
    selectAvatar: 'Select avatar {{emoji}}',
  },
  customizer: {
    title: 'Customize Avatar',
    backAria: 'Back to home',
    applyButton: 'Save Avatar',
    tabs: {
      background: 'Background',
      shirt: 'Shirt',
      skin: 'Skin',
    },
    colorOptionAria: 'Color {{index}}',
  },
  rooms: {
    backAria: 'Back to home',
    newRoom: 'NEW ROOM',
    newRoomUnavailable: 'This feature is not available yet',
  },
  roomInfo: {
    play: 'PLAY',
    players: 'Players',
    theme: 'Theme',
    toWin: 'To Win',
    open: 'OPEN',
    points: '{{count}} pts',
  },
} as const;
