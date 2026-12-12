import { StrictMode } from 'react';
import { describe, expect, it, vi } from 'vitest';
import { fireEvent, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { Link, Outlet, Route, Routes, useNavigate } from 'react-router';
import { AppLayout } from '@/components/AppLayout';
import { ProductDrafts } from '@/components/ProductDrafts';
import { ProductPage } from '@/routes/ProductPage';
import { strings } from '@/lib/strings';
import { queryKeys } from '@/lib/queries';
import { listCaptures } from '@/lib/offlineQueue';
import { mockFetch, testUser } from '@/testing/fetchMock';
import {
  CATEGORY_LIST,
  makePhoto,
  makePrice,
  makeProductDetail,
  makeProductRating,
  makeRating,
  TEST_EAN,
} from '@/testing/fixtures';
import { renderWithProviders } from '@/testing/render';
import { mockUpload } from '@/testing/xhrMock';

/**
 * The product screen: reading it, rating it, correcting it, deleting it.
 *
 * The three numbers on this screen mean different things — the own rating, the
 * household average, the number of votes — and most of what is checked here is
 * that they stay apart, both on screen and in the requests they cause.
 */

const CATEGORIES = { path: '/categories', body: { categories: CATEGORY_LIST } };

/**
 * Who is logged in is decided by the `/auth/me` route the test sets up. With
 * the navigation, the catalogue is one tap away and the way back is the
 * browser history, which is what a swipe from the edge of the screen uses.
 */
function renderProduct(withNavigation = false) {
  return renderWithProviders(
    <Routes>
      <Route element={withNavigation ? <AppLayout /> : <DraftLayout />}>
        <Route path="/products/:id" element={<ProductPage />} />
        <Route
          path="/"
          element={
            <>
              <p>Katalog</p>
              <HistoryBack label="Zurück zum Produkt" />
              <Link to="/products/prod-1">Produkt neu öffnen</Link>
            </>
          }
        />
      </Route>
    </Routes>,
    { route: '/products/prod-1' },
  );
}

function DraftLayout() {
  return (
    <ProductDrafts>
      <Outlet />
    </ProductDrafts>
  );
}

function HistoryBack({ label }: { label: string }) {
  const navigate = useNavigate();
  return <button onClick={() => void navigate(-1)}>{label}</button>;
}

/** Off to the catalogue through the navigation, and back through the history. */
async function leaveAndReturn(user: ReturnType<typeof userEvent.setup>): Promise<void> {
  await user.click(screen.getByRole('link', { name: strings.nav.catalogue }));
  await user.click(await screen.findByRole('button', { name: 'Zurück zum Produkt' }));
}

const ADMIN = { ...testUser, id: 'admin-1', username: 'chef', role: 'admin' as const };

/** Leave the save in flight until the test has revisited the history entry. */
function holdResponse<T>(body: T) {
  let finish!: () => void;
  const pending = new Promise<T>((resolve) => {
    finish = () => resolve(body);
  });
  return { pending, finish };
}

describe('ProductPage', () => {
  it('moves focus to the rating after the linked product loads', async () => {
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);
    // jsdom has no layout or scrollIntoView.
    const scroll = vi.fn();
    const previous = Object.getOwnPropertyDescriptor(HTMLElement.prototype, 'scrollIntoView');
    Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', {
      value: scroll,
      configurable: true,
    });
    try {
      renderWithProviders(
        <StrictMode>
          <Routes>
            <Route element={<DraftLayout />}>
              <Route path="/products/:id" element={<ProductPage />} />
            </Route>
          </Routes>
        </StrictMode>,
        { route: '/products/prod-1#rating' },
      );
      const heading = await screen.findByRole('heading', { name: strings.rating.own });
      await waitFor(() => expect(heading).toHaveFocus());
      expect(scroll).toHaveBeenCalledTimes(1);
      expect(scroll).toHaveBeenCalledWith({ block: 'start' });

      // The editor mounts again once the product form closes; the link has
      // done its job by then and must not pull the screen down a second time.
      const user = userEvent.setup();
      scroll.mockClear();
      await user.click(screen.getByRole('button', { name: strings.product.editTitle }));
      await user.click(screen.getByRole('button', { name: strings.common.cancel }));
      expect(await screen.findByRole('heading', { name: strings.rating.own })).not.toHaveFocus();
      expect(scroll).not.toHaveBeenCalled();
    } finally {
      if (previous) Object.defineProperty(HTMLElement.prototype, 'scrollIntoView', previous);
      else Reflect.deleteProperty(HTMLElement.prototype, 'scrollIntoView');
    }
  });

  it('shows the product with its average and its own rating', async () => {
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      {
        path: '/products/prod-1',
        body: {
          product: makeProductDetail({
            ratings: { average: 4.5, count: 2 },
            ownRating: makeRating({ stars: 5, comment: 'Sehr gut' }),
          }),
        },
      },
    ]);

    renderProduct();

    expect(await screen.findByRole('heading', { name: 'Apfelsaft' })).toBeInTheDocument();
    expect(screen.getByText(/Bio Hof/)).toBeInTheDocument();

    // Average and number of votes belong to the same fact and are read as one.
    const average = screen.getByText(strings.rating.average).parentElement;
    expect(average).toHaveTextContent(/4[.,]5/);
    expect(average).toHaveTextContent(strings.rating.count(2));

    // The own rating is in the editor, ready to be changed.
    expect(screen.getByRole('radio', { name: strings.rating.starLabel(5) })).toBeChecked();
    expect(screen.getByLabelText(new RegExp(strings.rating.comment))).toHaveValue('Sehr gut');
  });

  it('saves a rating only when the button is pressed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      {
        path: '/products/prod-1/rating',
        method: 'PUT',
        body: {
          rating: makeRating({ stars: 3, comment: 'geht so' }),
          ratings: { average: 3, count: 1 },
        },
      },
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    await user.click(screen.getByRole('radio', { name: strings.rating.starLabel(3) }));
    await user.type(screen.getByLabelText(new RegExp(strings.rating.comment)), 'geht so');

    // A tap on a star is not a save; brushing one while scrolling must not
    // overwrite a verdict.
    expect(fetchMock.mock.calls.some(([, init]) => (init as RequestInit)?.method === 'PUT')).toBe(
      false,
    );

    await user.click(screen.getByRole('button', { name: strings.rating.save }));

    await waitFor(() => {
      const put = fetchMock.mock.calls.find(([, init]) => (init as RequestInit)?.method === 'PUT');
      expect(JSON.parse(String((put?.[1] as RequestInit).body))).toEqual({
        stars: 3,
        comment: 'geht so',
      });
    });
  });

  it('opens the form from the pencil beside the name', async () => {
    const user = userEvent.setup();
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    // Both ways in stay: the pencil at the top, the labelled button at the end.
    expect(screen.getByRole('button', { name: strings.common.edit })).toBeInTheDocument();
    await user.click(screen.getByRole('button', { name: strings.product.editTitle }));

    expect(screen.getByRole('heading', { name: strings.product.editTitle })).toBeInTheDocument();
    expect(screen.getByLabelText(new RegExp(strings.fields.name))).toHaveValue('Apfelsaft');
  });

  it('corrects the shared catalogue without asking for a role', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', method: 'PATCH', body: { product: makeProductDetail() } },
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    await user.click(screen.getByRole('button', { name: strings.common.edit }));
    const name = screen.getByLabelText(new RegExp(strings.fields.name));
    await user.clear(name);
    await user.type(name, 'Apfelsaft naturtrüb');
    await user.click(screen.getByRole('button', { name: strings.common.save }));

    await waitFor(() => {
      const patch = fetchMock.mock.calls.find(
        ([, init]) => (init as RequestInit)?.method === 'PATCH',
      );
      expect(JSON.parse(String((patch?.[1] as RequestInit).body))).toMatchObject({
        name: 'Apfelsaft naturtrüb',
      });
    });
  });

  it('opens the form with the price watch mark and saves it like any other field', async () => {
    const user = userEvent.setup();
    const marked = makeProductDetail({ priceWatch: true });
    const fetchMock = mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', method: 'PATCH', body: { product: marked } },
      { path: '/products/prod-1', body: { product: marked } },
    ]);

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    // Nothing on the screen itself changes: rating and prices are there as usual.
    expect(screen.queryByLabelText(strings.product.priceWatch)).not.toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: strings.common.edit }));
    const checkbox = screen.getByLabelText(strings.product.priceWatch);
    expect(checkbox).toBeChecked();
    expect(checkbox).toHaveAccessibleDescription(strings.product.priceWatchHint);
    await user.click(checkbox);
    await user.click(screen.getByRole('button', { name: strings.common.save }));

    await waitFor(() => {
      const patch = fetchMock.mock.calls.find(
        ([, init]) => (init as RequestInit)?.method === 'PATCH',
      );
      expect(JSON.parse(String((patch?.[1] as RequestInit).body))).toMatchObject({
        priceWatch: false,
      });
    });
  });

  it('names every category of the product', async () => {
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      {
        path: '/products/prod-1',
        body: {
          product: makeProductDetail({
            categories: [
              { id: 'cat-drinks', name: 'Getränke' },
              { id: 'cat-vegan', name: 'Vegan' },
            ],
          }),
        },
      },
    ]);

    renderProduct();

    expect(await screen.findByText(/Getränke, Vegan/)).toBeInTheDocument();
  });

  it('opens the form with the categories ticked and saves the changed set', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', method: 'PATCH', body: { product: makeProductDetail() } },
      {
        path: '/products/prod-1',
        body: {
          product: makeProductDetail({
            categories: [
              { id: 'cat-drinks', name: 'Getränke' },
              { id: 'cat-vegan', name: 'Vegan' },
              // Deleted by an administrator while the page was open.
              { id: 'cat-gone', name: 'Saisonal' },
            ],
          }),
        },
      },
    ]);

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    await user.click(screen.getByRole('button', { name: strings.common.edit }));

    expect(await screen.findByRole('checkbox', { name: 'Getränke' })).toBeChecked();
    expect(
      screen.getByRole('button', { name: strings.product.categoryRemove('Vegan') }),
    ).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: strings.product.categoryRemove('Vegan') }));
    await user.selectOptions(
      screen.getByRole('combobox', { name: strings.product.categoryAdd }),
      'Bio',
    );
    await user.click(screen.getByRole('button', { name: strings.common.save }));

    await waitFor(() => {
      const patch = fetchMock.mock.calls.find(
        ([, init]) => (init as RequestInit)?.method === 'PATCH',
      );
      // The deleted one is not sent back: it would only turn the save into a 400.
      expect(JSON.parse(String((patch?.[1] as RequestInit).body))).toMatchObject({
        categoryIds: ['cat-drinks', 'cat-organic'],
      });
    });
  });

  it('keeps deleting to administrators and asks before it does', async () => {
    const user = userEvent.setup();

    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    const view = renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    expect(screen.queryByRole('button', { name: strings.common.delete })).not.toBeInTheDocument();
    view.unmount();

    const fetchMock = mockFetch([
      { path: '/auth/me', body: { user: ADMIN } },
      CATEGORIES,
      { path: '/products/prod-1', method: 'DELETE', body: { ok: true } },
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    await user.click(screen.getByRole('button', { name: strings.common.delete }));
    // One press arms it, the second one carries it out.
    expect(
      fetchMock.mock.calls.some(([, init]) => (init as RequestInit)?.method === 'DELETE'),
    ).toBe(false);

    await user.click(screen.getByRole('button', { name: strings.product.deleteConfirm }));

    expect(await screen.findByText('Katalog')).toBeInTheDocument();
  });

  it('uploads a picked photo and shows how far it has got', async () => {
    const user = userEvent.setup();
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);
    const upload = mockUpload();

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    const file = new File([new Uint8Array(64)], 'IMG_0815.jpg', { type: 'image/jpeg' });
    await user.upload(screen.getByLabelText(strings.photo.take), file);

    // Preview first: a picture of a thumb should be noticed before the wait.
    expect(await screen.findByAltText(strings.photo.previewAlt)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: strings.photo.upload }));

    upload().emitProgress(30, 60);
    await waitFor(() => {
      expect(screen.getByRole('progressbar')).toHaveValue(0.5);
    });

    upload().respond(201, { photo: makePhoto() });
    expect(await screen.findByText(strings.photo.uploaded)).toBeInTheDocument();
  });

  it('takes a picture from the library as well as from the camera', async () => {
    const user = userEvent.setup();
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);
    const upload = mockUpload();

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    // The camera button carries `capture`, which is exactly what makes iOS
    // skip the library; the second one must not carry it.
    const camera = screen.getByLabelText(strings.photo.take);
    const library = screen.getByLabelText(strings.photo.choose);
    expect(camera).toHaveAttribute('capture', 'environment');
    expect(library).not.toHaveAttribute('capture');

    await user.upload(
      library,
      new File([new Uint8Array(64)], 'IMG_0042.jpg', { type: 'image/jpeg' }),
    );
    expect(await screen.findByAltText(strings.photo.previewAlt)).toBeInTheDocument();

    await user.click(screen.getByRole('button', { name: strings.photo.upload }));
    upload().respond(201, { photo: makePhoto() });

    expect(await screen.findByText(strings.photo.uploaded)).toBeInTheDocument();
  });

  it('brings the buttons of the preview to the lower edge of the screen', async () => {
    const user = userEvent.setup();
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);
    const scrollBy = vi.fn();
    vi.stubGlobal('scrollBy', scrollBy);
    vi.stubGlobal('visualViewport', { height: 800 });

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    await user.upload(
      screen.getByLabelText(strings.photo.take),
      new File([new Uint8Array(64)], 'foto.jpg', { type: 'image/jpeg' }),
    );
    const image = await screen.findByAltText(strings.photo.previewAlt);

    // Nothing moves while the picture has no height yet.
    expect(scrollBy).not.toHaveBeenCalled();

    // jsdom loads no pictures and measures nothing; the buttons therefore
    // report a bottom of 0, which is above the lower edge and pulls the page
    // upwards. What is checked here is that the load moves the page at all.
    fireEvent.load(image);
    expect(scrollBy).toHaveBeenCalledTimes(1);
  });

  it('offers a retry when the upload fails and keeps the picture', async () => {
    const user = userEvent.setup();
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);
    const upload = mockUpload();

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    await user.upload(
      screen.getByLabelText(strings.photo.take),
      new File([new Uint8Array(64)], 'foto.jpg', { type: 'image/jpeg' }),
    );
    await screen.findByAltText(strings.photo.previewAlt);

    await user.click(screen.getByRole('button', { name: strings.photo.upload }));
    upload().fail();

    expect(await screen.findByRole('button', { name: strings.photo.retry })).toBeInTheDocument();
    // The prepared picture is still there, so retrying is one tap.
    expect(screen.getByAltText(strings.photo.previewAlt)).toBeInTheDocument();
  });

  it('shows what the household thought, with the own verdict marked', async () => {
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      {
        path: '/products/prod-1',
        body: {
          product: makeProductDetail({
            ratings: { average: 3.5, count: 2 },
            ownRating: makeRating({ stars: 5 }),
            allRatings: [
              makeProductRating({
                username: 'bert',
                userId: 'user-bert',
                stars: 2,
                comment: 'zu süß',
              }),
              makeProductRating({ username: 'anna', userId: testUser.id, stars: 5 }),
            ],
          }),
        },
      },
    ]);

    renderProduct();

    expect(await screen.findByText('bert')).toBeInTheDocument();
    expect(screen.getByText('zu süß')).toBeInTheDocument();
    // Only the caller's own entry carries the marker.
    expect(screen.getAllByText(strings.rating.householdYou)).toHaveLength(1);
  });

  it('names the others by their display name, and by username without one', async () => {
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      {
        path: '/products/prod-1',
        body: {
          product: makeProductDetail({
            ratings: { average: 3.5, count: 2 },
            allRatings: [
              makeProductRating({
                username: 'bert',
                displayName: 'Bert vom Balkon',
                userId: 'user-bert',
                stars: 2,
              }),
              makeProductRating({ username: 'carla', userId: 'user-carla', stars: 7 }),
            ],
            prices: [makePrice({ username: 'bert', displayName: 'Bert vom Balkon' })],
          }),
        },
      },
      { path: '/prices/shops', body: { shops: [] } },
    ]);

    renderProduct();

    expect(await screen.findByText('Bert vom Balkon')).toBeInTheDocument();
    // Nobody sees the username of an account that has named itself.
    expect(screen.queryByText('bert')).not.toBeInTheDocument();
    // Carla has no display name, so hers stands in for it.
    expect(screen.getByText('carla')).toBeInTheDocument();
    // The price history follows the same rule.
    expect(screen.getByText(/erfasst von Bert vom Balkon/u)).toBeInTheDocument();
  });

  it('names who added the product', async () => {
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      {
        path: '/products/prod-1',
        body: {
          product: makeProductDetail({
            createdBy: 'user-bert',
            createdByUsername: 'bert',
            createdByDisplayName: 'Bert vom Balkon',
          }),
        },
      },
    ]);

    renderProduct();

    expect(await screen.findByText(/Angelegt von Bert vom Balkon am /u)).toBeInTheDocument();
  });

  it('marks a product the caller added', async () => {
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    renderProduct();

    expect(await screen.findByText(/Angelegt von dir am /u)).toBeInTheDocument();
    expect(screen.queryByText(new RegExp(`von ${testUser.username} am`, 'u'))).toBeNull();
  });

  it('records a price in cents, whatever separator was typed', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/prices/shops', body: { shops: ['Bioladen'] } },
      {
        path: '/products/prod-1/prices',
        method: 'POST',
        body: { price: makePrice() },
      },
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    const { client } = renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    // Opening a product after a hasPrice catalogue query leaves it cached.
    // Adding its first price must invalidate the cached list too.
    const listKey = queryKeys.products.list({ hasPrice: true });
    const emptyPage = { products: [], total: 0, nextCursor: null };
    client.setQueryData(listKey, { pages: [emptyPage] });

    await user.type(screen.getByLabelText(new RegExp(strings.price.amount)), '1,99');
    // Restricted to the input: the suggestion list next to it carries the
    // word "Einkaufsort" in its own label.
    await user.type(
      screen.getByLabelText(new RegExp(strings.price.shop), { selector: 'input' }),
      'Bioladen',
    );
    await user.click(screen.getByRole('button', { name: strings.price.add }));

    await waitFor(() => {
      const post = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).endsWith('/products/prod-1/prices') &&
          (init as RequestInit)?.method === 'POST',
      );
      expect(post).toBeDefined();
      const body = JSON.parse(String((post?.[1] as RequestInit).body)) as Record<string, unknown>;
      // Whole cents on the wire, never a decimal.
      expect(body.cents).toBe(199);
      expect(body.shop).toBe('Bioladen');
    });
    await waitFor(() => {
      expect(client.getQueryState(listKey)?.isInvalidated).toBe(true);
    });
  });

  it('invalidates the price-filtered catalogue after removing the last price', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/prices/shops', body: { shops: [] } },
      { path: '/prices/price-1', method: 'DELETE', body: { ok: true } },
      {
        path: '/products/prod-1',
        body: { product: makeProductDetail({ prices: [makePrice()] }) },
      },
    ]);

    const { client } = renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    const listKey = queryKeys.products.list({ hasPrice: true });
    const cachedPage = { products: [makeProductDetail()], total: 1, nextCursor: null };
    client.setQueryData(listKey, { pages: [cachedPage] });

    await user.click(screen.getByRole('button', { name: /Eintrag über .* löschen/u }));

    await waitFor(() => {
      const deleteCall = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).endsWith('/prices/price-1') && (init as RequestInit)?.method === 'DELETE',
      );
      expect(deleteCall).toBeDefined();
      expect(client.getQueryState(listKey)?.isInvalidated).toBe(true);
    });
  });

  it('sends the offer mark and clears it for the next entry', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/prices/shops', body: { shops: [] } },
      {
        path: '/products/prod-1/prices',
        method: 'POST',
        body: { price: makePrice({ special: true }) },
      },
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    const special = screen.getByRole('checkbox', { name: strings.price.special });
    expect(special).not.toBeChecked();
    // The mark sits in one row with the amount, and the amount has no hint.
    const amountField = screen.getByLabelText(new RegExp(strings.price.amount));
    expect(special.closest('.price-entry')).toContainElement(amountField);
    expect(amountField).not.toHaveAttribute('aria-describedby');
    expect(screen.queryByText(/Komma oder Punkt/)).not.toBeInTheDocument();

    await user.type(screen.getByLabelText(new RegExp(strings.price.amount)), '0,99');
    await user.click(special);
    await user.click(screen.getByRole('button', { name: strings.price.add }));

    await waitFor(() => {
      const post = fetchMock.mock.calls.find(
        ([url, init]) =>
          String(url).endsWith('/products/prod-1/prices') &&
          (init as RequestInit)?.method === 'POST',
      );
      expect(post).toBeDefined();
      const body = JSON.parse(String((post?.[1] as RequestInit).body)) as Record<string, unknown>;
      expect(body.cents).toBe(99);
      expect(body.special).toBe(true);
    });
    // An offer is the exception; the next entry starts as a usual price.
    await waitFor(() => {
      expect(special).not.toBeChecked();
    });
  });

  it('says so when the amount is not one, instead of sending a zero', async () => {
    const user = userEvent.setup();
    const fetchMock = mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/prices/shops', body: { shops: [] } },
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    await user.type(screen.getByLabelText(new RegExp(strings.price.amount)), 'teuer');
    await user.click(screen.getByRole('button', { name: strings.price.add }));

    expect(await screen.findByText(strings.price.amountInvalid)).toBeInTheDocument();
    expect(
      fetchMock.mock.calls.some(([url]) => String(url).endsWith('/products/prod-1/prices')),
    ).toBe(false);
  });

  it('marks the cheapest recorded purchase in the history', async () => {
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/prices/shops', body: { shops: [] } },
      {
        path: '/products/prod-1',
        body: {
          product: makeProductDetail({
            prices: [
              makePrice({ id: 'price-2', cents: 249, shop: 'Supermarkt' }),
              makePrice({ id: 'price-1', cents: 179, shop: 'Discounter' }),
            ],
          }),
        },
      },
    ]);

    renderProduct();

    // Once in the summary above the list and once in the row it belongs to.
    expect(await screen.findAllByText(/Discounter/)).toHaveLength(2);
    // The label of the summary and the badge on the cheapest row.
    expect(screen.getAllByText(strings.price.lowest)).toHaveLength(2);
  });

  it('keeps an offer out of the cheapest price and names it on a line of its own', async () => {
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/prices/shops', body: { shops: [] } },
      {
        path: '/products/prod-1',
        body: {
          product: makeProductDetail({
            prices: [
              makePrice({ id: 'price-3', cents: 99, shop: 'Aktionsmarkt', special: true }),
              makePrice({ id: 'price-2', cents: 249, shop: 'Supermarkt' }),
              makePrice({ id: 'price-1', cents: 179, shop: 'Discounter' }),
            ],
          }),
        },
      },
    ]);

    renderProduct();

    const lowest = await screen.findByText(strings.price.lowest, { selector: 'dt' });
    expect(lowest.parentElement).toHaveTextContent(/1[.,]79/);
    expect(lowest.parentElement).not.toHaveTextContent(/0[.,]99/);

    const lowestSpecial = screen.getByText(strings.price.lowestSpecial, { selector: 'dt' });
    expect(lowestSpecial.parentElement).toHaveTextContent(/0[.,]99/);
    expect(lowestSpecial.parentElement).toHaveTextContent(/Aktionsmarkt/);

    // The badge of the cheapest row sits on the usual price, the offer has its own.
    expect(screen.getAllByText(strings.price.lowest)).toHaveLength(2);
    expect(screen.getByText(strings.price.special, { selector: '.badge' })).toBeInTheDocument();
  });

  it('leaves the line of offers out while there is none', async () => {
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/prices/shops', body: { shops: [] } },
      {
        path: '/products/prod-1',
        body: { product: makeProductDetail({ prices: [makePrice()] }) },
      },
    ]);

    renderProduct();

    expect(await screen.findByText(strings.price.lowest, { selector: 'dt' })).toBeInTheDocument();
    expect(screen.queryByText(strings.price.lowestSpecial)).not.toBeInTheDocument();
  });

  it('shows a dish with its source and the cost of a portion, without an EAN', async () => {
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/prices/shops', body: { shops: [] } },
      {
        path: '/products/prod-1',
        body: {
          product: makeProductDetail({
            kind: 'dish',
            ean: null,
            name: 'Spaghetti',
            variant: 'Bolognese',
            brand: null,
            categories: [],
            prices: [makePrice({ cents: 240, shop: null })],
          }),
        },
      },
    ]);

    renderProduct();

    const heading = await screen.findByRole('heading', { name: /Spaghetti/ });
    expect(heading).toHaveTextContent(strings.product.dishBadge);
    expect(screen.getByText(/Bolognese · Ohne Quelle/)).toBeInTheDocument();
    expect(screen.queryByText(strings.product.eanLabel)).not.toBeInTheDocument();

    expect(screen.getByRole('heading', { name: strings.price.dishTitle })).toBeInTheDocument();
    expect(screen.getByText(strings.price.dishLatest).parentElement).toHaveTextContent(/2[.,]40/);
    // Nothing is bought in a shop: neither the field nor "Ohne Ort" in the rows.
    expect(screen.queryByLabelText(new RegExp(strings.price.shop))).not.toBeInTheDocument();
    expect(screen.queryByText(new RegExp(strings.price.noShop))).not.toBeInTheDocument();
    expect(screen.queryByRole('checkbox', { name: strings.price.special })).not.toBeInTheDocument();
    expect(
      screen.getByLabelText(new RegExp(strings.price.dishAmount)).closest('.price-entry'),
    ).toBeNull();
    expect(screen.getByLabelText(new RegExp(strings.price.dishAmount))).toBeInTheDocument();
  });

  it('gives a product without a barcode one from the form', async () => {
    const user = userEvent.setup();
    const loose = makeProductDetail({ ean: null, name: 'Dinkelbrot' });
    const fetchMock = mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', method: 'PATCH', body: { product: loose } },
      { path: '/products/prod-1', body: { product: loose } },
    ]);

    renderProduct();
    await screen.findByRole('heading', { name: 'Dinkelbrot' });
    expect(screen.getByText(strings.product.eanLabel).parentElement).toHaveTextContent(
      strings.product.noEan,
    );

    await user.click(screen.getByRole('button', { name: strings.common.edit }));
    await user.type(screen.getByLabelText(new RegExp(strings.fields.ean)), TEST_EAN);
    await user.click(screen.getByRole('button', { name: strings.common.save }));

    await waitFor(() => {
      const patch = fetchMock.mock.calls.find(
        ([, init]) => (init as RequestInit)?.method === 'PATCH',
      );
      expect(JSON.parse(String((patch?.[1] as RequestInit).body))).toMatchObject({
        ean: TEST_EAN,
        name: 'Dinkelbrot',
      });
    });
  });

  it('offers no EAN field for a product that has one', async () => {
    const user = userEvent.setup();
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    await user.click(screen.getByRole('button', { name: strings.common.edit }));

    expect(screen.getByLabelText(new RegExp(strings.fields.name))).toBeInTheDocument();
    expect(screen.queryByLabelText(new RegExp(`^${strings.fields.ean}`))).not.toBeInTheDocument();
  });

  it('explains instead of queueing a rating of an entry without an EAN', async () => {
    const user = userEvent.setup();
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/prices/shops', body: { shops: [] } },
      { path: '/products/prod-1/rating', method: 'PUT', networkError: true },
      {
        path: '/products/prod-1',
        body: { product: makeProductDetail({ kind: 'dish', ean: null, name: 'Gulasch' }) },
      },
    ]);

    renderProduct();
    await screen.findByRole('heading', { name: /Gulasch/ });

    await user.click(screen.getByRole('radio', { name: strings.rating.starLabel(8) }));
    await user.click(screen.getByRole('button', { name: strings.rating.save }));

    expect(await screen.findByText(strings.offlineCapture.unavailable)).toBeInTheDocument();
    expect(
      screen.queryByRole('button', { name: strings.offlineCapture.keep }),
    ).not.toBeInTheDocument();
    expect(await listCaptures()).toHaveLength(0);
  });

  it('offers to keep a rating that never left the device, and queues it', async () => {
    const user = userEvent.setup();
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/prices/shops', body: { shops: [] } },
      { path: '/products/prod-1/rating', method: 'PUT', networkError: true },
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    renderProduct();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    await user.click(screen.getByRole('radio', { name: strings.rating.starLabel(4) }));
    await user.click(screen.getByRole('button', { name: strings.rating.save }));

    // The offer only appears for a failure that never reached the server.
    await user.click(await screen.findByRole('button', { name: strings.offlineCapture.keep }));

    expect(await screen.findByText(strings.offlineCapture.kept)).toBeInTheDocument();

    const queued = await listCaptures();
    expect(queued).toHaveLength(1);
    expect(queued[0]).toMatchObject({ ean: TEST_EAN, state: 'pending' });
    expect(queued[0]?.rating).toMatchObject({ stars: 4 });
  });

  it('shows the photos of a product with the primary one marked', async () => {
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      {
        path: '/products/prod-1',
        body: {
          product: makeProductDetail({
            primaryPhotoId: 'photo-2',
            photos: [
              makePhoto({ isPrimary: false }),
              makePhoto({ id: 'photo-2', width: 900, height: 1500 }),
            ],
          }),
        },
      },
    ]);

    renderProduct();

    expect(await screen.findByText(strings.photo.isPrimary)).toBeInTheDocument();
    const photo = screen.getByAltText(strings.catalogue.photoAlt('Apfelsaft'));
    expect(photo).toHaveAttribute('width', '900');
    expect(photo).toHaveAttribute('height', '1500');
    expect(screen.getByRole('button', { name: strings.photo.setPrimary })).toBeInTheDocument();
  });
});

describe('ProductPage on the way back', () => {
  it('reopens a correction left unsaved for the catalogue, until it is cancelled', async () => {
    const user = userEvent.setup();
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    renderProduct(true);
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    await user.click(screen.getByRole('button', { name: strings.common.edit }));
    const name = screen.getByLabelText(new RegExp(strings.fields.name));
    await user.clear(name);
    await user.type(name, 'Apfelsaft naturtrüb');
    await user.click(screen.getByRole('checkbox', { name: strings.product.priceWatch }));

    await leaveAndReturn(user);

    expect(
      await screen.findByRole('heading', { name: strings.product.editTitle }),
    ).toBeInTheDocument();
    expect(screen.getByLabelText(new RegExp(strings.fields.name))).toHaveValue(
      'Apfelsaft naturtrüb',
    );
    expect(screen.getByRole('checkbox', { name: strings.product.priceWatch })).toBeChecked();

    // Cancelled, the correction is gone for this entry too.
    await user.click(screen.getByRole('button', { name: strings.common.cancel }));
    await leaveAndReturn(user);
    expect(await screen.findByRole('heading', { name: 'Apfelsaft' })).toBeInTheDocument();
    expect(screen.queryByLabelText(new RegExp(strings.fields.name))).not.toBeInTheDocument();
  });

  it('opens a new visit of the same product in the plain view', async () => {
    const user = userEvent.setup();
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    renderProduct(true);
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    await user.click(screen.getByRole('button', { name: strings.common.edit }));
    await user.type(screen.getByLabelText(new RegExp(strings.fields.name)), ' trüb');

    await user.click(screen.getByRole('link', { name: strings.nav.catalogue }));
    await user.click(await screen.findByRole('link', { name: 'Produkt neu öffnen' }));

    expect(await screen.findByRole('heading', { name: 'Apfelsaft' })).toBeInTheDocument();
    expect(screen.queryByLabelText(new RegExp(strings.fields.name))).not.toBeInTheDocument();
  });

  it('keeps a correction locked until an in-flight save succeeds', async () => {
    const user = userEvent.setup();
    const body = { product: makeProductDetail() };
    const { pending, finish } = holdResponse(body);
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1', method: 'PATCH', body: pending },
      { path: '/products/prod-1', body },
    ]);

    renderProduct(true);
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    await user.click(screen.getByRole('button', { name: strings.common.edit }));
    await user.type(screen.getByLabelText(new RegExp(strings.fields.name)), ' trüb');
    await user.click(screen.getByRole('button', { name: strings.common.save }));
    await leaveAndReturn(user);
    expect(screen.getByRole('button', { name: strings.common.saving })).toBeDisabled();
    expect(screen.getByLabelText(new RegExp(strings.fields.name))).toBeDisabled();
    expect(screen.getByRole('button', { name: strings.common.cancel })).toBeDisabled();

    finish();
    await screen.findByRole('heading', { name: 'Apfelsaft' });

    await leaveAndReturn(user);
    expect(await screen.findByRole('heading', { name: 'Apfelsaft' })).toBeInTheDocument();
    expect(screen.queryByLabelText(new RegExp(strings.fields.name))).not.toBeInTheDocument();
  });

  it('does not allow another price submission when returning during a save', async () => {
    const user = userEvent.setup();
    const { pending, finish } = holdResponse({ price: makePrice() });
    const fetchMock = mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      { path: '/prices/shops', body: { shops: [] } },
      { path: '/products/prod-1/prices', method: 'POST', body: pending },
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    renderProduct(true);
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    await user.type(screen.getByLabelText(strings.price.amount), '2,49');
    await user.click(screen.getByRole('button', { name: strings.price.add }));
    await leaveAndReturn(user);

    const amount = screen.getByLabelText(strings.price.amount);
    expect(amount).toHaveValue('2,49');
    expect(amount).toBeDisabled();
    const submit = screen.getByRole('button', { name: strings.price.adding });
    expect(submit).toBeDisabled();
    await user.click(submit);
    expect(
      fetchMock.mock.calls.filter(([, init]) => (init as RequestInit)?.method === 'POST'),
    ).toHaveLength(1);

    finish();
    await waitFor(() => expect(amount).toHaveValue(''));
    expect(amount).toBeEnabled();
  });

  it('keeps an unsaved rating and a price being typed, and starts over once it is recorded', async () => {
    const user = userEvent.setup();
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/prices/shops', body: { shops: [] } },
      { path: '/products/prod-1/prices', method: 'POST', body: { price: makePrice() } },
      {
        path: '/products/prod-1',
        body: {
          product: makeProductDetail({ ownRating: makeRating({ stars: 5, comment: 'Gut' }) }),
        },
      },
    ]);

    renderProduct(true);
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    await user.click(screen.getByRole('radio', { name: strings.rating.starLabel(8) }));
    const comment = screen.getByLabelText(new RegExp(strings.rating.comment));
    await user.clear(comment);
    await user.type(comment, 'Besser als gedacht');
    await user.type(screen.getByLabelText(new RegExp(strings.price.amount)), '1,99');
    await user.type(
      screen.getByLabelText(new RegExp(strings.price.shop), { selector: 'input' }),
      'Bioladen',
    );

    await leaveAndReturn(user);

    await screen.findByRole('heading', { name: 'Apfelsaft' });
    expect(screen.getByRole('radio', { name: strings.rating.starLabel(8) })).toBeChecked();
    expect(screen.getByLabelText(new RegExp(strings.rating.comment))).toHaveValue(
      'Besser als gedacht',
    );
    expect(screen.getByLabelText(new RegExp(strings.price.amount))).toHaveValue('1,99');

    // Recorded, the price does not come back a second time; the shop stays.
    await user.click(screen.getByRole('button', { name: strings.price.add }));
    await waitFor(() => {
      expect(screen.getByLabelText(new RegExp(strings.price.amount))).toHaveValue('');
    });
    await leaveAndReturn(user);
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    expect(screen.getByLabelText(new RegExp(strings.price.amount))).toHaveValue('');
    expect(
      screen.getByLabelText(new RegExp(strings.price.shop), { selector: 'input' }),
    ).toHaveValue('Bioladen');
  });

  it('starts the price over once it is kept for the offline queue', async () => {
    const user = userEvent.setup();
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/prices/shops', body: { shops: [] } },
      { path: '/products/prod-1/prices', method: 'POST', networkError: true },
      { path: '/products/prod-1', body: { product: makeProductDetail() } },
    ]);

    renderProduct(true);
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    await user.type(screen.getByLabelText(new RegExp(strings.price.amount)), '2,49');
    await user.click(screen.getByRole('button', { name: strings.price.add }));
    await user.click(await screen.findByRole('button', { name: strings.offlineCapture.keep }));

    expect(await screen.findByText(strings.offlineCapture.kept)).toBeInTheDocument();
    expect((await listCaptures())[0]?.price).toMatchObject({ cents: 249 });
    // Queued once is enough: neither the form nor the way back offers it again.
    expect(screen.getByLabelText(new RegExp(strings.price.amount))).toHaveValue('');
    await leaveAndReturn(user);
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    expect(screen.getByLabelText(new RegExp(strings.price.amount))).toHaveValue('');
  });

  it('clears a queued rating draft and offers to queue a subsequent rating', async () => {
    const user = userEvent.setup();
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      { path: '/prices/shops', body: { shops: [] } },
      { path: '/products/prod-1/rating', method: 'PUT', networkError: true },
      {
        path: '/products/prod-1',
        body: {
          product: makeProductDetail({ ownRating: makeRating({ stars: 5, comment: 'Gut' }) }),
        },
      },
    ]);

    renderProduct(true);
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    const selectStars = async (stars: number) =>
      user.click(screen.getByRole('radio', { name: strings.rating.starLabel(stars) }));
    const save = () => user.click(screen.getByRole('button', { name: strings.rating.save }));

    await selectStars(8);
    await save();
    await user.click(await screen.findByRole('button', { name: strings.offlineCapture.keep }));
    expect(await screen.findByText(strings.offlineCapture.kept)).toBeInTheDocument();
    expect((await listCaptures()).map(({ rating }) => rating?.stars)).toEqual([8]);

    await selectStars(9);
    await save();
    expect(await screen.findByRole('button', { name: strings.offlineCapture.keep })).toBeEnabled();
    await selectStars(10);
    await leaveAndReturn(user);
    expect(screen.getByRole('radio', { name: strings.rating.starLabel(10) })).toBeChecked();
    await user.click(screen.getByRole('button', { name: strings.offlineCapture.keep }));
    expect(await screen.findByText(strings.offlineCapture.kept)).toBeInTheDocument();

    await leaveAndReturn(user);
    expect(screen.getByRole('radio', { name: strings.rating.starLabel(5) })).toBeChecked();
    expect((await listCaptures()).map(({ rating }) => rating?.stars)).toEqual([8, 10]);
  });

  it('shows the saved rating again once the changed one is saved', async () => {
    const user = userEvent.setup();
    const saved = makeRating({ stars: 8, comment: 'Besser als gedacht' });
    mockFetch([
      { path: '/auth/me', body: { user: testUser } },
      CATEGORIES,
      { path: '/products/prod-1/rating', method: 'PUT', body: { rating: saved } },
      {
        path: '/products/prod-1',
        body: {
          product: makeProductDetail({ ownRating: makeRating({ stars: 5, comment: 'Gut' }) }),
        },
      },
    ]);

    renderProduct(true);
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    await user.click(screen.getByRole('radio', { name: strings.rating.starLabel(8) }));
    await user.click(screen.getByRole('button', { name: strings.rating.save }));
    expect(await screen.findByText(strings.common.saved)).toBeInTheDocument();

    // The draft ended with the save: back on the entry, the editor reads the
    // rating from the server again (here still the old answer of the mock).
    await leaveAndReturn(user);
    await screen.findByRole('heading', { name: 'Apfelsaft' });
    expect(screen.getByRole('radio', { name: strings.rating.starLabel(5) })).toBeChecked();
  });
});
