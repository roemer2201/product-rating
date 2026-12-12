import { PHOTO_FIELD } from '@product-rating/shared';
import type {
  Category,
  ChangePasswordInput,
  CreateCategoryInput,
  CreateInviteInput,
  CreateProductInput,
  CreateUserInput,
  Invite,
  CreatePriceInput,
  CreateResetLinkInput,
  LoginInput,
  MovePhotoInput,
  PasswordResetLink,
  Photo,
  Price,
  PhotoSize,
  PriceWatchFilter,
  Product,
  ProductDetail,
  ProductListPage,
  ProductKind,
  ProductSortField,
  PushAvailability,
  PushDeviceState,
  PushSubscriptionInput,
  Rating,
  RatingListPage,
  RatingSortField,
  RatingSummary,
  RedeemResetInput,
  RegisterInput,
  ResetPasswordInput,
  SessionInfo,
  SortOrder,
  TrashEntry,
  UpdateCategoryInput,
  UpdateProductInput,
  UpdateProfileInput,
  UpdateUserInput,
  UpsertRatingInput,
  User,
} from '@product-rating/shared';
import { apiErrorText } from '@/lib/strings';

/**
 * The typed client for `/api/v1`.
 *
 * Everything that talks to the server goes through `request()`: it is the one
 * place that knows about credentials, the JSON envelope and — most of all —
 * how a failure becomes an `ApiError` with a German sentence in it. Screens
 * therefore never inspect a status code, they render `error.message`.
 *
 * The client is deliberately a thin mapping of the routes rather than a layer
 * with its own opinions: caching belongs to TanStack Query (`queries.ts`),
 * validation to the shared zod schemas.
 */

/**
 * Same origin as the app; the Vite dev server proxies it to the API.
 *
 * `BASE_URL` is the path this bundle was built for and always ends with a
 * slash — `/` unless `PRODUCT_RATING_BASE_PATH` named a sub-path. Deriving the
 * API address from it is what makes a deployment under a sub-path work: the
 * browser asks for `/produkte/api/v1/…`, the reverse proxy strips the prefix
 * again, and the server keeps answering on `/api/v1/…` without knowing about
 * any of it.
 */
export const API_BASE = `${import.meta.env.BASE_URL}api/v1`;

/** The error envelope every failing route answers with. */
interface ErrorBody {
  error?: {
    code?: string;
    message?: string;
    details?: Record<string, unknown>;
  };
}

interface ApiErrorInit {
  status: number;
  code: string;
  details?: Record<string, unknown> | undefined;
  /** The server's own English wording — for the console, never for the screen. */
  serverMessage?: string | undefined;
  cause?: unknown;
}

/**
 * A failed request, with a message that can be shown to a user.
 *
 * A request that never reached the server is one of these too, with `status: 0`
 * and the code `network_error` — a screen should not have to tell a refused
 * connection from a rejected one.
 */
export class ApiError extends Error {
  readonly status: number;
  readonly code: string;
  readonly details: Record<string, unknown> | undefined;
  readonly serverMessage: string | undefined;

  constructor(init: ApiErrorInit) {
    super(apiErrorText(init.status, init.code, init.details), { cause: init.cause });
    this.name = 'ApiError';
    this.status = init.status;
    this.code = init.code;
    this.details = init.details;
    this.serverMessage = init.serverMessage;
  }

  /** True for anything the client itself could not send off. */
  get isNetworkError(): boolean {
    return this.status === 0;
  }

  /** True while the session is missing or no longer valid. */
  get isUnauthorized(): boolean {
    return this.status === 401;
  }

  static network(cause: unknown): ApiError {
    return new ApiError({ status: 0, code: 'network_error', cause });
  }

  /**
   * Reads the error envelope out of a response. A proxy answering with HTML
   * has no envelope, which is why the parse failure is swallowed: the status
   * alone is enough for a usable message.
   */
  static async fromResponse(response: Response): Promise<ApiError> {
    let text = '';
    try {
      text = await response.text();
    } catch {
      // A connection that died mid-body; the status still says enough.
    }
    return ApiError.fromBody(response.status, text);
  }

  /** The same, for the upload which is an `XMLHttpRequest` and has no `Response`. */
  static fromBody(status: number, text: string): ApiError {
    let code = 'unknown_error';
    let serverMessage: string | undefined;
    let details: Record<string, unknown> | undefined;

    try {
      const body = JSON.parse(text) as ErrorBody;
      if (body.error !== undefined) {
        code = body.error.code ?? code;
        serverMessage = body.error.message;
        details = body.error.details;
      }
    } catch {
      // Not JSON — keep the status and move on.
    }

    return new ApiError({ status, code, details, serverMessage });
  }
}

export function isApiError(error: unknown): error is ApiError {
  return error instanceof ApiError;
}

/** The sentence to show for any thrown value, error or not. */
export function errorMessage(error: unknown): string {
  if (isApiError(error)) return error.message;
  return apiErrorText(0, 'unknown_error');
}

type QueryValue = string | number | boolean | undefined;

/** Builds a query string, leaving out everything that is not set. */
export function buildQuery(params: Record<string, QueryValue>): string {
  const search = new URLSearchParams();

  for (const [key, value] of Object.entries(params)) {
    if (value === undefined) continue;
    search.set(key, String(value));
  }

  const query = search.toString();
  return query === '' ? '' : `?${query}`;
}

export interface CaptureRequestOptions {
  expectedUserId?: string;
}

interface RequestOptions extends CaptureRequestOptions {
  method?: 'GET' | 'POST' | 'PUT' | 'PATCH' | 'DELETE';
  /** Sent as a JSON body; mutually exclusive with `body`. */
  json?: unknown;
  /** Sent as is — `FormData` for the photo upload, which sets its own type. */
  body?: BodyInit;
  signal?: AbortSignal;
}

async function request<T>(path: string, options: RequestOptions = {}): Promise<T> {
  const { method = 'GET', json, body, signal } = options;

  const headers: Record<string, string> = { accept: 'application/json' };
  if (options.expectedUserId !== undefined) headers['x-capture-owner'] = options.expectedUserId;
  let payload = body;

  if (json !== undefined) {
    headers['content-type'] = 'application/json';
    payload = JSON.stringify(json);
  }

  let response: Response;
  try {
    response = await fetch(`${API_BASE}${path}`, {
      method,
      headers,
      // The session lives in a cookie of this very origin; nothing is ever
      // sent to a third party, so `same-origin` is the honest setting.
      credentials: 'same-origin',
      ...(payload === undefined ? {} : { body: payload }),
      ...(signal === undefined ? {} : { signal }),
    });
  } catch (error) {
    // An aborted request is a decision of the caller, not a failure.
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw ApiError.network(error);
  }

  if (!response.ok) throw await ApiError.fromResponse(response);
  if (response.status === 204) return undefined as T;

  return (await response.json()) as T;
}

const path = (...segments: string[]): string =>
  segments.map((segment) => encodeURIComponent(segment)).join('/');

/** What an upload reports back while it is running. */
export interface UploadOptions extends CaptureRequestOptions {
  /** Name of the upload part; the server generates the name on disk itself. */
  filename?: string | undefined;
  /** Share of the body that has left the device, between 0 and 1. */
  onProgress?: ((fraction: number) => void) | undefined;
  signal?: AbortSignal | undefined;
}

/**
 * A `POST` with a body whose progress can be watched.
 *
 * The one place in the client that is not `fetch`: uploading a photo over a
 * phone connection takes long enough that a bar has to move, and `fetch` cannot
 * report how far a request body has got. Everything else — the credentials, the
 * error envelope, the German message — is kept identical to `request()`, so a
 * failed upload is the same `ApiError` as any other failure.
 */
function uploadRequest<T>(path: string, body: FormData, options: UploadOptions = {}): Promise<T> {
  const { onProgress, signal } = options;

  return new Promise<T>((resolve, reject) => {
    const xhr = new XMLHttpRequest();
    xhr.open('POST', `${API_BASE}${path}`);
    xhr.responseType = 'text';
    xhr.setRequestHeader('accept', 'application/json');
    if (options.expectedUserId !== undefined)
      xhr.setRequestHeader('x-capture-owner', options.expectedUserId);

    const abort = (): void => {
      xhr.abort();
    };

    const finish = (): void => {
      signal?.removeEventListener('abort', abort);
    };

    if (onProgress !== undefined) {
      xhr.upload.addEventListener('progress', (event) => {
        // Without a known length there is nothing honest to show.
        if (event.lengthComputable && event.total > 0) onProgress(event.loaded / event.total);
      });
    }

    xhr.addEventListener('load', () => {
      finish();
      const text = typeof xhr.response === 'string' ? xhr.response : '';

      if (xhr.status < 200 || xhr.status >= 300) {
        reject(ApiError.fromBody(xhr.status, text));
        return;
      }

      // The upload answers `201` with a body; be tolerant of an empty one.
      try {
        resolve((text === '' ? undefined : JSON.parse(text)) as T);
      } catch (error) {
        reject(new ApiError({ status: xhr.status, code: 'unknown_error', cause: error }));
      }
    });

    xhr.addEventListener('error', () => {
      finish();
      reject(ApiError.network(new Error('upload failed')));
    });

    xhr.addEventListener('timeout', () => {
      finish();
      reject(ApiError.network(new Error('upload timed out')));
    });

    xhr.addEventListener('abort', () => {
      finish();
      reject(new DOMException('upload aborted', 'AbortError'));
    });

    if (signal !== undefined) {
      if (signal.aborted) {
        reject(new DOMException('upload aborted', 'AbortError'));
        return;
      }
      signal.addEventListener('abort', abort, { once: true });
    }

    xhr.send(body);
  });
}

/** Query of `GET /api/v1/products`; every parameter may be left out. */
export type ProductListParams = {
  q?: string | undefined;
  categoryId?: string | undefined;
  kind?: ProductKind | undefined;
  minStars?: number | undefined;
  ratedByMe?: boolean | undefined;
  createdByMe?: boolean | undefined;
  hasPrice?: boolean | undefined;
  priceWatch?: PriceWatchFilter | undefined;
  sort?: ProductSortField | undefined;
  order?: SortOrder | undefined;
  limit?: number | undefined;
  cursor?: string | undefined;
};

/** Query of `GET /api/v1/ratings/mine`. */
export type MyRatingsParams = {
  sort?: RatingSortField | undefined;
  order?: SortOrder | undefined;
  limit?: number | undefined;
  cursor?: string | undefined;
};

/**
 * The version the server reports, or `null` when the answer does not say.
 *
 * Read from `/healthz`, which sits outside `/api/v1` but below `BASE_URL`, so
 * a sub-path deployment reaches it the same way. A degraded instance answers
 * `503` with the same body and still knows its version; anything that is not
 * that body - a proxy that does not pass the address on, say - is no version
 * rather than an error.
 */
async function serverVersion(signal?: AbortSignal): Promise<string | null> {
  let response: Response;
  try {
    response = await fetch(`${import.meta.env.BASE_URL}healthz`, {
      headers: { accept: 'application/json' },
      credentials: 'same-origin',
      ...(signal === undefined ? {} : { signal }),
    });
  } catch (error) {
    if (error instanceof DOMException && error.name === 'AbortError') throw error;
    throw ApiError.network(error);
  }

  try {
    const body = (await response.json()) as { version?: unknown };
    return typeof body.version === 'string' ? body.version : null;
  } catch {
    return null;
  }
}

export const api = {
  server: {
    version: serverVersion,
  },

  auth: {
    me: (signal?: AbortSignal) =>
      request<{ user: User }>('/auth/me', signal === undefined ? {} : { signal }),

    login: (input: LoginInput) =>
      request<{ user: User }>('/auth/login', { method: 'POST', json: input }),

    logout: () => request<{ ok: true }>('/auth/logout', { method: 'POST' }),

    register: (input: RegisterInput) =>
      request<{ user: User }>('/auth/register', { method: 'POST', json: input }),

    changePassword: (input: ChangePasswordInput) =>
      request<{ ok: true; revokedSessions: number }>('/auth/password', {
        method: 'POST',
        json: input,
      }),

    /** Sets or clears the own display name; nothing else about the account. */
    updateProfile: (input: UpdateProfileInput) =>
      request<{ user: User }>('/auth/profile', { method: 'PATCH', json: input }),

    sessions: () => request<{ sessions: SessionInfo[] }>('/auth/sessions'),

    revokeSession: (id: string) =>
      request<{ ok: true }>(`/${path('auth', 'sessions', id)}`, { method: 'DELETE' }),

    /** Revokes every session except the one making the request. */
    revokeOtherSessions: () => request<{ revoked: number }>('/auth/sessions', { method: 'DELETE' }),

    /** Which account a password link belongs to; `400` once it is spent. */
    resetTarget: (token: string) =>
      request<{ username: string }>(`/${path('auth', 'reset', token)}`),

    /** Sets a password against a link and signs the account in. */
    redeemReset: (input: RedeemResetInput) =>
      request<{ user: User }>('/auth/reset', { method: 'POST', json: input }),
  },

  push: {
    status: (userId: string) => request<PushDeviceState>('/push', { expectedUserId: userId }),
    adminStatus: () => request<PushAvailability>('/admin/push'),
    setEnabled: (enabled: boolean) =>
      request<PushAvailability>('/admin/push', { method: 'PATCH', json: { enabled } }),
    subscribe: (input: PushSubscriptionInput, userId: string) =>
      request<{ id: string; endpoint: string }>('/push/subscriptions', {
        method: 'PUT',
        json: input,
        expectedUserId: userId,
      }),
    unsubscribe: (id: string, userId: string) =>
      request<void>(`/${path('push', 'subscriptions', id)}`, {
        method: 'DELETE',
        expectedUserId: userId,
      }),
    test: (id: string, userId: string) =>
      request<void>(`/${path('push', 'subscriptions', id, 'test')}`, {
        method: 'POST',
        expectedUserId: userId,
      }),
  },

  products: {
    list: (params: ProductListParams = {}, signal?: AbortSignal) =>
      request<ProductListPage>(
        `/products${buildQuery(params)}`,
        signal === undefined ? {} : { signal },
      ),

    get: (id: string, options: CaptureRequestOptions = {}) =>
      request<{ product: ProductDetail }>(`/${path('products', id)}`, options),

    /** Lookup after a scan; answers `404` for an EAN nobody has entered yet. */
    byEan: (ean: string, options: CaptureRequestOptions = {}) =>
      request<{ product: ProductDetail }>(`/${path('products', 'by-ean', ean)}`, options),

    /** With `price`, the first entry of the price history is stored in the same request. */
    create: (input: CreateProductInput, options: CaptureRequestOptions = {}) =>
      request<{ product: Product; restored: boolean; price: Price | null }>('/products', {
        method: 'POST',
        json: input,
        ...options,
      }),

    update: (id: string, input: UpdateProductInput) =>
      request<{ product: Product }>(`/${path('products', id)}`, { method: 'PATCH', json: input }),

    /**
     * Administrators only; moves the product to the trash. Ratings, photos and
     * the EAN stay with it until the trash is emptied.
     */
    remove: (id: string) =>
      request<{ ok: true; trashed: true; removedRatings: number; removedPhotos: number }>(
        `/${path('products', id)}`,
        { method: 'DELETE' },
      ),
  },

  categories: {
    /** The whole list, alphabetically; every product form shows it. */
    list: (options: CaptureRequestOptions = {}) =>
      request<{ categories: Category[] }>('/categories', options),

    /** Administrators only, like the other two below. */
    create: (input: CreateCategoryInput) =>
      request<{ category: Category }>('/categories', { method: 'POST', json: input }),

    update: (id: string, input: UpdateCategoryInput) =>
      request<{ category: Category }>(`/${path('categories', id)}`, {
        method: 'PATCH',
        json: input,
      }),

    /** Takes the category off every product carrying it; says how many. */
    remove: (id: string) =>
      request<{ ok: true; removedFrom: number }>(`/${path('categories', id)}`, {
        method: 'DELETE',
      }),
  },

  trash: {
    list: () => request<{ entries: TrashEntry[] }>('/trash'),

    restore: (id: string) =>
      request<{ product: Product }>(`/${path('trash', id, 'restore')}`, { method: 'POST' }),

    /** The only call that really removes a product, image files included. */
    purge: (id: string) =>
      request<{ ok: true; removedRatings: number; removedPhotos: number }>(
        `/${path('trash', id)}`,
        { method: 'DELETE' },
      ),
  },

  ratings: {
    /** Creates or replaces the caller's own rating of a product. */
    upsert: (productId: string, input: UpsertRatingInput, options: CaptureRequestOptions = {}) =>
      request<{ rating: Rating; ratings: RatingSummary }>(
        `/${path('products', productId, 'rating')}`,
        { method: 'PUT', json: input, ...options },
      ),

    remove: (productId: string) =>
      request<{ ok: true; ratings: RatingSummary }>(`/${path('products', productId, 'rating')}`, {
        method: 'DELETE',
      }),

    mine: (params: MyRatingsParams = {}, signal?: AbortSignal) =>
      request<RatingListPage>(
        `/ratings/mine${buildQuery(params)}`,
        signal === undefined ? {} : { signal },
      ),
  },

  photos: {
    /**
     * Uploads one image, reporting how far the body has got. The name is only
     * a label on the part: the server distrusts it and generates its own.
     */
    upload: (productId: string, file: Blob, options: UploadOptions = {}) => {
      const form = new FormData();
      if (options.filename === undefined) form.append(PHOTO_FIELD, file);
      else form.append(PHOTO_FIELD, file, options.filename);

      return uploadRequest<{ photo: Photo }>(
        `/${path('products', productId, 'photos')}`,
        form,
        options,
      );
    },

    /** Swaps the picture of a photo; the answer carries its new identifier. */
    replace: (id: string, file: Blob, filename: string, options: CaptureRequestOptions = {}) => {
      const form = new FormData();
      form.append(PHOTO_FIELD, file, filename);
      return request<{ photo: Photo }>(`/${path('photos', id, 'image')}`, {
        ...options,
        method: 'PUT',
        body: form,
      });
    },

    remove: (id: string) => request<{ ok: true }>(`/${path('photos', id)}`, { method: 'DELETE' }),

    setPrimary: (id: string) =>
      request<{ photo: Photo }>(`/${path('photos', id, 'primary')}`, { method: 'PUT' }),

    /** Moves a photo inside the gallery; answers with the new order. */
    move: (id: string, position: number) =>
      request<{ photos: Photo[] }>(`/${path('photos', id, 'position')}`, {
        method: 'PUT',
        json: { position } satisfies MovePhotoInput,
      }),

    /**
     * Source for an `<img>`. The route wants a session, which the browser
     * attaches by itself because the URL is same origin.
     */
    url: (id: string, size: PhotoSize = 'full') =>
      `${API_BASE}/${path('media', id)}${buildQuery({ size })}`,
  },

  prices: {
    /** Shops that have been entered before, for the suggestion list. */
    shops: () => request<{ shops: string[] }>('/prices/shops'),

    add: (productId: string, input: CreatePriceInput, options: CaptureRequestOptions = {}) =>
      request<{ price: Price }>(`/${path('products', productId, 'prices')}`, {
        method: 'POST',
        json: input,
        ...options,
      }),

    remove: (id: string) => request<{ ok: true }>(`/${path('prices', id)}`, { method: 'DELETE' }),
  },

  invites: {
    list: () => request<{ invites: Invite[] }>('/invites'),

    create: (input: CreateInviteInput = {}) =>
      request<{ invite: Invite }>('/invites', { method: 'POST', json: input }),

    revoke: (code: string) =>
      request<{ ok: true }>(`/${path('invites', code)}`, { method: 'DELETE' }),
  },

  users: {
    list: () => request<{ users: User[] }>('/users'),

    create: (input: CreateUserInput) =>
      request<{ user: User }>('/users', { method: 'POST', json: input }),

    update: (id: string, input: UpdateUserInput) =>
      request<{ user: User }>(`/${path('users', id)}`, { method: 'PATCH', json: input }),

    resetPassword: (id: string, input: ResetPasswordInput) =>
      request<{ ok: true; revokedSessions: number }>(`/${path('users', id, 'password')}`, {
        method: 'POST',
        json: input,
      }),

    /**
     * Issues a password link. The answer is the only place the token exists —
     * the server keeps its hash — so a link that is not copied is replaced,
     * never looked up.
     */
    resetLink: (id: string, input: CreateResetLinkInput = {}) =>
      request<{ link: PasswordResetLink }>(`/${path('users', id, 'reset-link')}`, {
        method: 'POST',
        json: input,
      }),

    /** Takes the password away; only a link gets into the account afterwards. */
    lock: (id: string) =>
      request<{ ok: true; revokedSessions: number }>(`/${path('users', id, 'lock')}`, {
        method: 'POST',
        json: {},
      }),
  },
};
