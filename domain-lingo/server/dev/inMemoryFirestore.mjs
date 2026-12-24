/**
 * Atomic in-memory Firestore fake supporting serialized transactions (for TOCTOU testing),
 * batch writes, where('field', '==', value), and optional .limit(n).
 *
 * Shared by Red-Team security tests and the Zero-GCP local staging devServer.
 */
export class InMemoryFirestore {
  constructor() {
    this.collections = new Map();
    this.txLock = Promise.resolve();
  }

  clear() {
    this.collections.clear();
  }

  getCol(name) {
    let col = this.collections.get(name);
    if (!col) {
      col = new Map();
      this.collections.set(name, col);
    }
    return col;
  }

  collection(name) {
    const col = this.getCol(name);
    const buildQuery = (field, value, limitCount = null) => ({
      limit: (n) => buildQuery(field, value, n),
      get: async () => {
        const docs = [];
        for (const [id, v] of col.entries()) {
          if (v[field] === value) {
            docs.push({
              ref: { __col: name, __id: id },
              data: () => ({ ...v }),
            });
            if (typeof limitCount === 'number' && docs.length >= limitCount) {
              break;
            }
          }
        }
        return { docs };
      },
    });

    return {
      doc: (id) => ({
        __col: name,
        __id: id,
        get: async () => {
          const data = col.get(id);
          return {
            exists: data !== undefined,
            data: () => (data ? { ...data } : undefined),
          };
        },
        set: async (data, opts) => {
          const prev = opts?.merge ? col.get(id) ?? {} : {};
          col.set(id, { ...prev, ...data });
        },
        delete: async () => {
          col.delete(id);
        },
      }),
      where: (field, _op, value) => buildQuery(field, value, null),
    };
  }

  batch() {
    const ops = [];
    return {
      set: (ref, data, opts) => {
        ops.push(() => {
          const col = this.getCol(ref.__col);
          const prev = opts?.merge ? col.get(ref.__id) ?? {} : {};
          col.set(ref.__id, { ...prev, ...data });
        });
      },
      delete: (ref) => {
        ops.push(() => {
          this.getCol(ref.__col).delete(ref.__id);
        });
      },
      commit: async () => {
        for (const op of ops) op();
      },
    };
  }

  async runTransaction(fn) {
    let release;
    const prev = this.txLock;
    this.txLock = new Promise((r) => {
      release = r;
    });
    await prev;
    try {
      const writes = [];
      const tx = {
        get: async (ref) => {
          const data = this.getCol(ref.__col).get(ref.__id);
          return {
            exists: data !== undefined,
            data: () => (data ? { ...data } : undefined),
          };
        },
        set: (ref, data, opts) => {
          writes.push(() => {
            const col = this.getCol(ref.__col);
            const prevData = opts?.merge ? col.get(ref.__id) ?? {} : {};
            col.set(ref.__id, { ...prevData, ...data });
          });
        },
      };
      const result = await fn(tx);
      for (const w of writes) w();
      return result;
    } finally {
      release();
    }
  }
}
