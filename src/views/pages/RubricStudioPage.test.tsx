import { fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import RubricStudioPage from './RubricStudioPage';
import { useRubricController } from '../../controllers/useRubricController';

jest.mock('../../controllers/useRubricController');

const mockUseRubricController = useRubricController as jest.MockedFunction<typeof useRubricController>;

const definition = {
  archetype: 'DEFINITION' as const,
  revision: 4,
  updatedAt: '2026-12-14T10:00:00Z',
  title: 'Giải thích khái niệm từ API',
  criteria: [{
    id: 'accuracy',
    name: 'Độ chính xác',
    description: 'Nội dung đúng và có căn cứ.',
    weight: 100,
    descriptors: ['Chưa đạt', 'Yếu', 'Cơ bản', 'Tốt', 'Xuất sắc'],
  }],
  classifications: [{ label: 'Cần cải thiện', minScore: 0 }, { label: 'Tốt', minScore: 7 }],
};

const draft = {
  expectedRevision: definition.revision,
  title: definition.title,
  criteria: definition.criteria.map(item => ({ ...item, descriptors: [...item.descriptors] })),
  classifications: definition.classifications.map(item => ({ ...item })),
};

const controller = (overrides: Partial<ReturnType<typeof useRubricController>> = {}): ReturnType<typeof useRubricController> => ({
  archetype: 'DEFINITION',
  definitions: [definition],
  draft,
  saved: definition,
  dirty: false,
  loading: false,
  loaded: true,
  busy: false,
  error: '',
  message: '',
  preview: null,
  scores: { accuracy: 4 },
  setScores: jest.fn(),
  select: jest.fn(),
  edit: jest.fn(),
  save: jest.fn(),
  runPreview: jest.fn(),
  load: jest.fn(),
  errors: [],
  ...overrides,
});

const renderPage = () => render(<MemoryRouter><RubricStudioPage /></MemoryRouter>);

describe('RubricStudioPage API contract states', () => {
  beforeEach(() => jest.clearAllMocks());

  it('shows loading state while the API request is pending', () => {
    mockUseRubricController.mockReturnValue(controller({ loading: true, loaded: false }));

    renderPage();

    expect(screen.getByRole('status').textContent).toContain('Đang tải bộ tiêu chí');
  });

  it('shows an API error and exposes the retry action', () => {
    const load = jest.fn();
    mockUseRubricController.mockReturnValue(controller({ error: 'Không tải được rubric', loaded: false, load }));

    renderPage();
    fireEvent.click(screen.getByRole('button', { name: 'Tải lại dữ liệu' }));

    expect(screen.getByRole('alert').textContent).toContain('Không tải được rubric');
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('renders rubric title, revision, criteria and classifications from API data', () => {
    mockUseRubricController.mockReturnValue(controller());

    renderPage();

    expect(screen.getByRole('option', { name: definition.title })).toBeTruthy();
    expect(screen.getByText('Phiên bản API')).toBeTruthy();
    expect(screen.getByText(String(definition.revision))).toBeTruthy();
    expect(screen.getByLabelText('Tên bộ tiêu chí')).toBeTruthy();
    expect(screen.getByLabelText('Tên tiêu chí')).toBeTruthy();
    expect(screen.getByLabelText('Nhãn xếp loại 1')).toBeTruthy();
  });

  it('renders preview score and contribution values returned by API', () => {
    mockUseRubricController.mockReturnValue(controller({
      preview: { score: 8.5, classification: 'Tốt', revision: 4, contributions: { accuracy: 8.5 } },
    }));

    renderPage();

    expect(screen.getByRole('status').textContent).toContain('Điểm: 8.5/10 · Tốt · Phiên bản 4');
    expect(screen.getByRole('status').textContent).toContain('accuracy: 8.5');
  });
});
