export const ROOM_TYPES = ['living', 'dining', 'kitchen', 'living-kitchen', 'bedroom', 'child', 'office', 'hall', 'bath', 'wc', 'laundry', 'storage', 'closet', 'garage', 'room', 'terrace', 'balcony', 'deck', 'porch', 'garden', 'patio'];
export const FIXED_TYPES = ['stairs', 'column', 'counter', 'sink', 'hob', 'range', 'fridge', 'bath', 'shower', 'toilet', 'basin', 'fireplace', 'closet', 'shelves', 'bench', 'washer', 'block', 'bed', 'sofa', 'table', 'coffee-table', 'armchair', 'desk'];
/** What the tool may add to a room: see "add" in plan-format.md. */
export const ADD = ['usual', 'furniture', 'nothing', 'all'];
/** Things a person could mistake for part of the plan when the tool made them up. */
export const FIXTURES = ['toilet', 'basin', 'bath', 'shower', 'washer', 'counter', 'sink', 'hob', 'range', 'fridge', 'hood'];
/** Things nobody carries out of a room: they cannot be "loose". */
export const BUILT_IN = [...FIXTURES, 'stairs', 'column', 'fireplace'];
export const KEYS = {
  plan: ['version', 'title', 'image', 'units', 'scale', 'heights', 'floors', 'assumptions', 'unsure'],
  scale: ['source', 'references'], reference: ['label', 'a', 'b', 'length', 'floor'], heights: ['ceiling', 'door', 'sill', 'head', 'slab'],
  floor: ['id', 'name', 'image', 'align', 'ceiling', 'points', 'walls', 'openings', 'rooms', 'fixed'],
  wall: ['id', 'a', 'b', 'thickness', 'kind', 'height', 'free_end'],
  opening: ['id', 'type', 'wall', 'at', 'width', 'hinge', 'opens_into', 'style', 'main_leaf', 'glazed', 'entrance', 'sill', 'head'],
  room: ['id', 'name', 'type', 'polygon', 'printed', 'add'], printed: ['size', 'area', 'parts'], part: ['name', 'box', 'size'],
  fixed: ['id', 'type', 'box', 'angle', 'height', 'faces', 'path', 'width', 'to_floor', 'steps', 'turn', 'loose'],
};
