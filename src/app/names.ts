// Names offered to a player who doesn't choose one.
const names = [
  'Ash', 'Bramble', 'Corbin', 'Dell', 'Ember', 'Fenn', 'Garnet', 'Hollis', 'Ivo', 'Juno', 'Kestrel', 'Lark',
  'Marrow', 'Nettle', 'Orrin', 'Perrin', 'Quill', 'Rook', 'Sorrel', 'Tamsin', 'Umber', 'Vesper', 'Wren', 'Yarrow',
] as const;

/** A name for a character, picked by a number from 0 up to but not including 1. */
export const offeredName = (pick: number) => names[Math.floor(pick * names.length)] ?? names[0];
