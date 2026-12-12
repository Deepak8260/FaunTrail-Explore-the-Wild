import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, expect, test, vi } from 'vitest';
import FavouritesPage from './FavouritesPage';
import SubmitObservationPage from './SubmitObservationPage';
import ObservationsPage from './ObservationsPage';
import AdminObservationPage from './AdminObservationPage';
import AdminDashboardPage from './AdminDashboardPage';
import AccountPage from './AccountPage';
import FavouriteButton from '../components/FavouriteButton';
import ObservationView from '../components/ObservationView';
import { useAuth } from '../hooks/useAuth';
import * as authApi from '../services/authService';
import * as fav from '../services/favouriteService';
import * as obs from '../services/observationService';
import * as upload from '../services/uploadService';
import { animal } from '../test/fixtures';
import { asUser, authValue } from '../test/auth';

vi.mock('../services/favouriteService');
vi.mock('../services/observationService');
vi.mock('../services/uploadService', async (original) => ({ ...(await original()), uploadPhoto: vi.fn() }));
vi.mock('../hooks/useAuth');
vi.mock('../services/authService');

const observation = (over = {}) => ({
  id: 7, title: 'Leopard at dusk', description: 'A leopard crossed the road near the gate.', location: 'Kruger', observationDate: '2026-06-01',
  status: 'pending', createdAt: '2026-06-02T10:00:00Z', updatedAt: '2026-06-02T10:00:00Z', submittedBy: { name: 'Asha Rao' }, imageCount: 1,
  rejectionReason: null, reviewedAt: null, images: [{ id: 3, contentType: 'image/png', sizeBytes: 100 }], ...over,
});
const page = (items, over = {}) => ({ observations: items, pagination: { page: 1, limit: 10, total: items.length, totalPages: 1, ...over } });

beforeEach(() => {
  vi.resetAllMocks();
  vi.mocked(useAuth).mockReturnValue(authValue({ user: asUser() }));
  obs.getPhotoUrl.mockResolvedValue({ url: 'http://storage/photo.png?sig=1', expiresIn: 300 });
});

const at = (ui, path = '/') => render(<MemoryRouter initialEntries={[path]}><Routes><Route path="*" element={ui} /></Routes></MemoryRouter>);

// ---------- favourites ----------
test('favourite button adds an animal and reports it', async () => {
  fav.getFavourites.mockResolvedValue([]);
  fav.addFavourite.mockResolvedValue({});
  at(<FavouriteButton animal={animal()} />);
  const button = await screen.findByRole('button', { name: /add to favourites/i });
  await userEvent.click(button);
  expect(fav.addFavourite).toHaveBeenCalledWith(1);
  expect(await screen.findByRole('button', { name: /saved to favourites/i })).toHaveAttribute('aria-pressed', 'true');
});

test('favourite button removes a saved animal; ALREADY_FAVOURITED / FAVOURITE_NOT_FOUND are harmless', async () => {
  fav.getFavourites.mockResolvedValue([{ animal: animal(), createdAt: 'x' }]);
  fav.removeFavourite.mockRejectedValue({ code: 'FAVOURITE_NOT_FOUND', status: 404, message: 'gone' });
  at(<FavouriteButton animal={animal()} />);
  await userEvent.click(await screen.findByRole('button', { name: /saved to favourites/i }));
  expect(await screen.findByRole('button', { name: /add to favourites/i })).toBeInTheDocument();
});

test('favourite button asks signed-out visitors to sign in instead of calling the API', async () => {
  vi.mocked(useAuth).mockReturnValue(authValue());
  at(<FavouriteButton animal={animal()} />);
  expect(await screen.findByRole('link', { name: /sign in to save/i })).toHaveAttribute('href', '/login');
  expect(fav.getFavourites).not.toHaveBeenCalled();
});

test('favourites page lists saved animals and removes one after confirmation, persisting through the API', async () => {
  fav.getFavourites.mockResolvedValueOnce([{ animal: animal(), createdAt: 'x' }]).mockResolvedValueOnce([]);
  fav.removeFavourite.mockResolvedValue({});
  at(<FavouritesPage />);
  await screen.findByRole('link', { name: 'Bengal Tiger' });
  await userEvent.click(screen.getByRole('button', { name: 'Remove' }));
  expect(fav.removeFavourite).not.toHaveBeenCalled(); // needs the second click
  await userEvent.click(screen.getByRole('button', { name: 'Yes, remove' }));
  expect(fav.removeFavourite).toHaveBeenCalledWith(1);
  expect(await screen.findByText('No favourites yet')).toBeInTheDocument();
  expect(screen.getByRole('status')).toHaveTextContent('was removed from your favourites');
});

test('favourites page shows an error with retry', async () => {
  fav.getFavourites.mockRejectedValueOnce({ message: 'Cannot reach the server' }).mockResolvedValueOnce([]);
  at(<FavouritesPage />);
  expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('No favourites yet')).toBeInTheDocument();
});

// ---------- submit observation ----------
const png = (name = 'leopard.png', size = 1000, type = 'image/png') => new File([new Uint8Array(size)], name, { type });
async function fillForm() {
  await userEvent.type(screen.getByLabelText('Title'), 'Leopard at dusk');
  await userEvent.type(screen.getByLabelText('What did you see?'), 'A leopard crossed the road near the gate.');
  await userEvent.type(screen.getByLabelText('Location'), 'Kruger');
  await userEvent.type(screen.getByLabelText('Date of sighting'), '2026-06-01');
}
const choose = (...files) => userEvent.upload(screen.getByLabelText('Choose photographs'), files);

beforeEach(() => { URL.createObjectURL = vi.fn(() => 'blob:preview'); URL.revokeObjectURL = vi.fn(); });

test('submit requires every field and at least one photo, and sends nothing when invalid', async () => {
  at(<SubmitObservationPage />);
  await userEvent.click(screen.getByRole('button', { name: 'Submit sighting' }));
  expect(screen.getByText(/title of at least 3/)).toBeInTheDocument();
  expect(screen.getByText(/Add at least one photograph/)).toBeInTheDocument();
  expect(upload.uploadPhoto).not.toHaveBeenCalled();
  expect(obs.createObservation).not.toHaveBeenCalled();
});

test('submit rejects non-image and oversized files before uploading', async () => {
  at(<SubmitObservationPage />);
  await userEvent.upload(screen.getByLabelText('Choose photographs'), png('notes.txt', 10, 'text/plain'), { applyAccept: false });
  expect(screen.getByRole('alert')).toHaveTextContent('only JPEG, PNG or WebP');
  await userEvent.upload(screen.getByLabelText('Choose photographs'), png('huge.png', 6 * 1024 * 1024));
  expect(screen.getByRole('alert')).toHaveTextContent('over the 5.0 MB limit');
  expect(screen.queryByRole('list')).not.toBeInTheDocument();
});

test('submit uploads each photo, then creates the observation with the verified upload ids', async () => {
  upload.uploadPhoto.mockResolvedValueOnce('11111111-aaaa').mockResolvedValueOnce('22222222-bbbb');
  obs.createObservation.mockResolvedValue(observation());
  at(<SubmitObservationPage />);
  await fillForm();
  await choose(png('a.png'), png('b.png'));
  await userEvent.click(screen.getByRole('button', { name: 'Submit sighting' }));
  expect(await screen.findByRole('heading', { name: 'Thank you!' })).toBeInTheDocument();
  expect(screen.getByText(/pending review/i)).toBeInTheDocument();
  expect(upload.uploadPhoto).toHaveBeenCalledTimes(2);
  expect(obs.createObservation).toHaveBeenCalledWith({
    title: 'Leopard at dusk', description: 'A leopard crossed the road near the gate.', location: 'Kruger', observationDate: '2026-06-01',
    uploadIds: ['11111111-aaaa', '22222222-bbbb'],
  });
});

test('submit shows a useful error when a photo fails and does not create the observation; retry uploads only what is missing', async () => {
  upload.uploadPhoto.mockResolvedValueOnce('11111111-aaaa').mockRejectedValueOnce({ message: 'The photo could not be uploaded. Check your connection and try again.', code: 'UPLOAD_FAILED' });
  at(<SubmitObservationPage />);
  await fillForm();
  await choose(png('a.png'), png('b.png'));
  await userEvent.click(screen.getByRole('button', { name: 'Submit sighting' }));
  expect(await screen.findByText(/“b.png” could not be uploaded/)).toBeInTheDocument();
  expect(screen.getByText('Uploaded and verified')).toBeInTheDocument();
  expect(obs.createObservation).not.toHaveBeenCalled();

  upload.uploadPhoto.mockResolvedValueOnce('33333333-cccc');
  obs.createObservation.mockResolvedValue(observation());
  await userEvent.click(screen.getByRole('button', { name: 'Submit sighting' }));
  await screen.findByRole('heading', { name: 'Thank you!' });
  expect(upload.uploadPhoto).toHaveBeenCalledTimes(3); // a.png was NOT uploaded again
  expect(obs.createObservation.mock.calls[0][0].uploadIds).toEqual(['11111111-aaaa', '33333333-cccc']);
});

test('submit blocks duplicate clicks while running', async () => {
  let finish;
  upload.uploadPhoto.mockReturnValue(new Promise((r) => { finish = r; }));
  obs.createObservation.mockResolvedValue(observation());
  at(<SubmitObservationPage />);
  await fillForm();
  await choose(png());
  await userEvent.click(screen.getByRole('button', { name: 'Submit sighting' }));
  const busy = await screen.findByRole('button', { name: /uploading photographs/i });
  expect(busy).toBeDisabled();
  finish('11111111-aaaa');
  await screen.findByRole('heading', { name: 'Thank you!' });
  expect(upload.uploadPhoto).toHaveBeenCalledTimes(1);
  expect(obs.createObservation).toHaveBeenCalledTimes(1);
});

test('submit shows server field errors', async () => {
  upload.uploadPhoto.mockResolvedValue('11111111-aaaa');
  obs.createObservation.mockRejectedValue({ code: 'VALIDATION_ERROR', status: 400, message: 'Invalid', details: [{ field: 'location', message: 'Location is not allowed' }] });
  at(<SubmitObservationPage />);
  await fillForm();
  await choose(png());
  await userEvent.click(screen.getByRole('button', { name: 'Submit sighting' }));
  expect(await screen.findByText('Location is not allowed')).toBeInTheDocument();
});

test('an expired upload resets the photos so the user can simply submit again', async () => {
  upload.uploadPhoto.mockResolvedValue('11111111-aaaa');
  obs.createObservation.mockRejectedValueOnce({ code: 'UPLOAD_EXPIRED', status: 410, message: 'expired' });
  at(<SubmitObservationPage />);
  await fillForm();
  await choose(png());
  await userEvent.click(screen.getByRole('button', { name: 'Submit sighting' }));
  expect(await screen.findByText(/need to be uploaded again/)).toBeInTheDocument();
  expect(screen.queryByText('Uploaded and verified')).not.toBeInTheDocument();
});

// ---------- observation lists ----------
test('sightings page shows approved sightings publicly and requests only approved (no mine)', async () => {
  vi.mocked(useAuth).mockReturnValue(authValue());
  obs.listObservations.mockResolvedValue(page([observation({ id: 1, status: 'approved', images: [{ id: 1 }] })]));
  at(<ObservationsPage />, '/observations');
  expect(await screen.findByRole('link', { name: 'Leopard at dusk' })).toHaveAttribute('href', '/observations/1');
  expect(obs.listObservations).toHaveBeenCalledWith(expect.objectContaining({ mine: undefined }), expect.anything());
  expect(screen.queryByRole('button', { name: 'My submissions' })).not.toBeInTheDocument();
});

test('my submissions shows status text and the rejection reason to the owner', async () => {
  obs.listObservations.mockResolvedValue(page([
    observation({ id: 1, status: 'pending' }),
    observation({ id: 2, title: 'Blurry bird', status: 'rejected', rejectionReason: 'Photograph is too blurry' }),
  ]));
  at(<ObservationsPage />, '/observations?view=mine');
  expect(await screen.findByText('Pending review')).toBeInTheDocument();
  expect(screen.getByText('Rejected')).toBeInTheDocument();
  expect(screen.getByText(/Photograph is too blurry/)).toBeInTheDocument();
  expect(obs.listObservations).toHaveBeenCalledWith(expect.objectContaining({ mine: 'true' }), expect.anything());
});

test('private photos are requested through the authorised URL endpoint, and only for owner/admin views', async () => {
  const { unmount } = render(<ObservationView observation={observation()} />);
  const img = await screen.findByRole('img', { name: /Leopard at dusk, photo 1 of 1/ });
  expect(img).toHaveAttribute('src', 'http://storage/photo.png?sig=1');
  expect(obs.getPhotoUrl).toHaveBeenCalledWith(7, 3, expect.anything());
  unmount();
  obs.getPhotoUrl.mockClear();
  render(<ObservationView observation={observation({ status: 'approved', images: [{ id: 3 }] })} />); // public view: ids only
  expect(screen.getByText(/private/i)).toBeInTheDocument();
  expect(obs.getPhotoUrl).not.toHaveBeenCalled();
});

// ---------- admin ----------
const adminAt = (id = 7) => render(
  <MemoryRouter initialEntries={[`/admin/observations/${id}`]}>
    <Routes><Route path="/admin/observations/:id" element={<AdminObservationPage />} /></Routes>
  </MemoryRouter>
);

test('admin approval needs confirmation, is saved through the API, and the screen follows the server answer', async () => {
  vi.mocked(useAuth).mockReturnValue(authValue({ user: asUser({ role: 'admin' }) }));
  obs.getObservation.mockResolvedValue(observation());
  obs.reviewObservation.mockResolvedValue(observation({ status: 'approved' }));
  adminAt();
  await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
  expect(obs.reviewObservation).not.toHaveBeenCalled();
  await userEvent.click(screen.getByRole('button', { name: 'Yes, approve' }));
  expect(obs.reviewObservation).toHaveBeenCalledWith(7, { decision: 'approved' });
  expect(await screen.findByText(/now publicly listed/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Approve' })).not.toBeInTheDocument();
});

test('admin rejection requires a reason and sends it', async () => {
  vi.mocked(useAuth).mockReturnValue(authValue({ user: asUser({ role: 'admin' }) }));
  obs.getObservation.mockResolvedValue(observation());
  obs.reviewObservation.mockResolvedValue(observation({ status: 'rejected', rejectionReason: 'Photograph is too blurry' }));
  adminAt();
  await userEvent.click(await screen.findByRole('button', { name: 'Reject…' }));
  await userEvent.click(screen.getByRole('button', { name: 'Confirm rejection' }));
  expect(screen.getByText(/reason of at least 3/)).toBeInTheDocument();
  expect(obs.reviewObservation).not.toHaveBeenCalled();
  await userEvent.type(screen.getByLabelText('Reason for rejection'), 'Photograph is too blurry');
  await userEvent.click(screen.getByRole('button', { name: 'Confirm rejection' }));
  expect(obs.reviewObservation).toHaveBeenCalledWith(7, { decision: 'rejected', rejectionReason: 'Photograph is too blurry' });
  expect(await screen.findByText(/Rejected\. The submitter can see your reason/)).toBeInTheDocument();
});

test('admin sees a clear message when someone else already reviewed it', async () => {
  vi.mocked(useAuth).mockReturnValue(authValue({ user: asUser({ role: 'admin' }) }));
  obs.getObservation.mockResolvedValueOnce(observation()).mockResolvedValueOnce(observation({ status: 'approved' }));
  obs.reviewObservation.mockRejectedValue({ code: 'ALREADY_REVIEWED', status: 409, message: 'done' });
  adminAt();
  await userEvent.click(await screen.findByRole('button', { name: 'Approve' }));
  await userEvent.click(screen.getByRole('button', { name: 'Yes, approve' }));
  expect(await screen.findByText(/already reviewed/)).toBeInTheDocument();
});

test('admin dashboard shows counts from the server', async () => {
  obs.listAdminObservations.mockImplementation(async (p) => page([], { total: { pending: 4, approved: 9, rejected: 2 }[p.status] }));
  render(<MemoryRouter><AdminDashboardPage /></MemoryRouter>);
  const pending = await screen.findByRole('link', { name: /Waiting for review/ });
  expect(within(pending).getByText('4')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Review 4 pending sightings/ })).toBeInTheDocument();
});

// ---------- account ----------
test('account page shows the user as the server reports them and signs out', async () => {
  const logout = vi.fn().mockResolvedValue();
  vi.mocked(useAuth).mockReturnValue(authValue({ user: asUser(), logout }));
  authApi.getCurrentUser.mockResolvedValue(asUser({ name: 'Asha Rao', email: 'asha@example.com', role: 'user' }));
  at(<AccountPage />, '/account');
  expect(await screen.findByText('asha@example.com')).toBeInTheDocument();
  expect(screen.getByText('Member')).toBeInTheDocument();
  await userEvent.click(screen.getByRole('button', { name: 'Sign out' }));
  expect(logout).toHaveBeenCalledTimes(1);
});

test('account page shows an error with retry', async () => {
  vi.mocked(useAuth).mockReturnValue(authValue({ user: asUser() }));
  authApi.getCurrentUser.mockRejectedValueOnce({ message: 'Cannot reach the server' }).mockResolvedValueOnce(asUser());
  at(<AccountPage />, '/account');
  expect(await screen.findByRole('alert')).toHaveTextContent('Cannot reach the server');
  await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
  expect(await screen.findByText('Asha Rao')).toBeInTheDocument();
});
