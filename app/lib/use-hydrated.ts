import {useSyncExternalStore} from 'react';

const never = () => () => {};
/** `false` ở server và trong lần vẽ đầu khớp với HTML có sẵn, sau đó là `true`. */
export const useHydrated = () => useSyncExternalStore(never, () => true, () => false);
