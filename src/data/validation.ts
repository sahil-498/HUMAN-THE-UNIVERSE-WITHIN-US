import { z } from 'zod';

// Use the standard parser under HUMAN's CSP, which disallows dynamic JavaScript evaluation.
z.config({ jitless: true });

export { z };
