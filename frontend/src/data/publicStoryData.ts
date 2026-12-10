export type PublicLabKind = 'code_fix' | 'pr_review' | 'incident_triage'

export const LAB_KIND_LABELS: Record<PublicLabKind, string> = {
  code_fix: 'Code Fix',
  pr_review: 'PR Review',
  incident_triage: 'Incident Triage',
}

export const PUBLIC_METRICS = [
  { value: '33', label: 'Khái niệm cốt lõi liên thông' },
  { value: '5 + 1', label: 'Lộ trình & Fresher SE Core' },
  { value: '275', label: 'Câu hỏi đào sâu 5 tầng' },
  { value: '33', label: 'Phòng Lab thực chiến cô lập' },
] as const

export interface JourneyChapterItem {
  id: 'discover' | 'visualize' | 'dialogue' | 'practice'
  step: string
  title: string
  subtitle: string
  description: string
  takeaway: string
}

export const JOURNEY_CHAPTERS: JourneyChapterItem[] = [
  {
    id: 'discover',
    step: 'Chặng 01',
    title: 'Định vị đúng chỗ bạn đang đứng',
    subtitle: 'Trần 50% — mở nhánh nhưng không cấp làm chủ ảo',
    description:
      'Khảo sát đầu vào phác họa năng lực hiện tại qua 5 mảng kỹ năng, mở sẵn các chặng đã vững với trần công nhận 50% để bạn vẫn chứng minh độ sâu trước khi nhận chứng nhận.',
    takeaway: 'Tiết kiệm thời gian ở phần đã biết, khóa chặt lỗ hổng nền tảng.',
  },
  {
    id: 'visualize',
    step: 'Chặng 02',
    title: 'Playbook 5 khối & Sơ đồ chuyển động',
    subtitle: 'Kiểm tra nhanh >= 80% mới mở bài đào sâu',
    description:
      'Mỗi chủ đề mở bằng tài liệu kỹ thuật 5 khối gắn bài toán doanh nghiệp và sơ đồ SVG chuyển động cho phép bật tình huống sự cố. Đạt tối thiểu 80% câu kiểm tra nhanh mới mở bước tiếp theo.',
    takeaway: 'Thấy rõ đường đi dữ liệu và bẫy production trước khi viết mã.',
  },
  {
    id: 'dialogue',
    step: 'Chặng 03',
    title: 'Đào sâu 5 tầng cùng Gia sư gợi mở',
    subtitle: 'Tối đa 3 lượt cộng dồn, mở khóa Lab ở Tầng 5',
    description:
      'Đi qua thang 5 mức từ khái niệm đến phân tích đánh đổi hệ thống. Khi còn thiếu ý ở mỗi tầng, bạn có tới 3 lượt bổ sung theo gợi ý Socratic; đạt Tầng 5 và từ 75% trở lên mới mở khóa Lab.',
    takeaway: 'Rèn tư duy phản biện kỹ thuật mạch lạc như khi phỏng vấn thật.',
  },
  {
    id: 'practice',
    step: 'Chặng 04',
    title: 'Thực hành 3 dạng Engineering Lab cô lập',
    subtitle: '15 Code Fix · 10 PR Review · 8 Incident Triage',
    description:
      'Thực hành trực tiếp trên không gian IDE với giới hạn thời gian chặt: tự sửa lỗi thực thi (Code Fix), rà soát Pull Request có bẫy ẩn (PR Review) hoặc khoanh vùng sự cố hệ thống (Incident Triage).',
    takeaway: 'Vượt qua 100% kiểm thử ẩn trong Lab mới ghi nhận làm chủ chủ đề.',
  },
]

export const ADAPTIVE_SITUATIONS = [
  {
    id: 'stuck',
    label: 'Khi bạn gặp một khái niệm quá khó',
    learnerSignal: 'Chưa đủ ý ở tầng phân tích kiến trúc hoặc đánh đổi thực tế.',
    plumoraResponse: 'Hệ thống giữ nguyên thành tích cao nhất và mở đường ôn đúng chỗ hổng.',
    nextSteps: [
      'Gia sư gợi mở nêu đúng khía cạnh còn thiếu thay vì đưa sẵn đáp án.',
      'Cho phép bổ sung tới 3 lượt cộng dồn và gợi ý đọc lại khối Playbook tương ứng.',
      'Ưu tiên củng cố khái niệm nền liên quan trước khi mở nhánh nâng cao.',
    ],
  },
  {
    id: 'rusty',
    label: 'Khi lâu ngày bạn chưa ôn lại bài cũ',
    learnerSignal: 'Độ bền ghi nhớ giảm dần theo thời gian khi chưa chạm lại chủ đề.',
    plumoraResponse: 'Nhắc ôn ngắn đúng thời điểm trước khi kiến thức trượt khỏi ngưỡng nhớ.',
    nextSteps: [
      'Tạo phiên ôn trọng tâm chỉ với một tình huống ngắn thay vì làm lại từ đầu.',
      'Kéo dài chu kỳ nhắc ôn sau mỗi lần bạn trả lời chuẩn xác.',
      'Đồng bộ trạng thái sẵn sàng sang các chuyên ngành dùng chung nền tảng.',
    ],
  },
  {
    id: 'ready',
    label: 'Khi bạn vượt qua Tầng 5 và 100% bài Lab',
    learnerSignal: 'Hoàn tất phân tích 5 tầng (>= 75%) và toàn bộ kiểm thử trong Lab.',
    plumoraResponse: 'Chủ đề đạt mức làm chủ trọn vẹn và tự động mở sáng các nhánh kế tiếp.',
    nextSteps: [
      'Nếu là chủ đề Lõi liên thông, tiến độ tự động mở khóa sang các chuyên ngành khác.',
      'Đề xuất chặng tiếp theo bám sát mục tiêu nghề nghiệp bạn đã chọn.',
      'Bắt đầu theo dõi độ bền trí nhớ dài hạn cho chủ đề vừa chinh phục.',
    ],
  },
  {
    id: 'fatigue',
    label: 'Khi phiên học kéo dài và độ chính xác giảm',
    learnerSignal: 'Liên tiếp trả lời sai hoặc thời gian phản hồi chậm dần trong cùng phiên.',
    plumoraResponse: 'Hệ thống tự giảm độ dốc gợi ý để giữ nhịp học bền vững.',
    nextSteps: [
      'Tạm ưu tiên các chủ đề ôn tập nhẹ hoặc củng cố nền tảng vừa sức.',
      'Tránh đẩy liên tiếp các bài Lab nặng khi tín hiệu tập trung suy giảm.',
      'Giữ trọn tiến độ đã đạt để bạn tiếp tục nhẹ nhàng ở phiên kế tiếp.',
    ],
  },
] as const

export interface CareerTrackStory {
  slug: 'backend' | 'frontend' | 'devops' | 'data_engineering' | 'testing_qa'
  shortLabel: string
  title: string
  tagline: string
  summary: string
  outcome: string
  labSummary: string
  highlights: readonly string[]
  stages: Array<{
    stage: string
    name: string
    concepts: Array<{
      title: string
      focus: string
      shared: boolean
      labType: PublicLabKind
    }>
  }>
}

export const FRESHER_CORE_TRACK = {
  id: 'fresher' as const,
  shortLabel: 'Fresher SE Core',
  title: 'Software Engineer Toàn Diện (Fresher SE Core)',
  tagline: 'Khởi đầu từ 6 chủ đề Lõi liên thông, sau đó tự động mở nhánh qua cả 33 khái niệm theo năng lực thật.',
  summary:
    'Dành cho sinh viên hoặc kỹ sư mới chưa chốt một chuyên ngành cố định: nắm chắc Mạng, Hệ điều hành, HTTP, SQL, Container và REST API trước khi đi sâu vào thế mạnh cá nhân.',
  outcome: 'Làm chủ nền tảng kỹ sư toàn diện xuyên suốt 5 hướng nghề nghiệp.',
  labSummary: '15 Code Fix · 10 PR Review · 8 Incident',
  highlights: [
    '6 chủ đề Lõi làm nền móng chung',
    '33 khái niệm bao phủ 5 chuyên ngành',
    'Tự động mở nhánh theo năng lực thật',
  ],
} as const

export const CAREER_TRACKS: CareerTrackStory[] = [
  {
    slug: 'backend',
    shortLabel: 'Backend',
    title: 'Kỹ sư Backend & Hệ thống Chịu tải Cao',
    tagline: 'Thiết kế API vững vàng, kiểm soát giao dịch dữ liệu và giữ hệ thống sống khỏe dưới tải lớn.',
    summary:
      'Từ nền tảng mạng, hệ điều hành và cơ sở dữ liệu đến thiết kế API mạch lạc, caching và bảo mật dịch vụ.',
    outcome: 'Tự tin thiết kế dịch vụ Web, kiểm soát giao dịch dữ liệu và xử lý sự cố hiệu năng.',
    labSummary: '9 Code Fix · 2 PR Review · 1 Incident',
    highlights: ['ACID & Chỉ mục SQL', 'REST API & Redis Cache', 'AuthN, RBAC & Phòng thủ API'],
    stages: [
      {
        stage: 'Tầng 1',
        name: 'Gốc rễ Máy tính & Mạng',
        concepts: [
          { title: 'Cách Internet vận hành (IP, DNS, TCP/UDP)', focus: 'Đường đi gói tin, bắt tay TCP/TLS và độ trễ', shared: true, labType: 'code_fix' },
          { title: 'Hệ điều hành, Tiến trình & Luồng xử lý', focus: 'CPU, bộ nhớ, đồng thời và tránh nghẽn I/O', shared: true, labType: 'incident_triage' },
        ],
      },
      {
        stage: 'Tầng 2',
        name: 'Giao tiếp Web & Dữ liệu',
        concepts: [
          { title: 'Giao thức Web HTTP & HTTPS', focus: 'Methods, Status Codes, Headers và Keep-Alive', shared: true, labType: 'code_fix' },
          { title: 'Cơ sở dữ liệu Quan hệ & SQL chuẩn', focus: 'Thiết kế bảng chuẩn hóa và truy vấn JOIN/Aggregate', shared: true, labType: 'code_fix' },
          { title: 'An toàn Giao dịch (ACID) & Đánh chỉ mục DB', focus: 'Cô lập giao dịch, khóa hàng và tối ưu B-Tree Index', shared: false, labType: 'code_fix' },
          { title: 'Cơ sở dữ liệu Phi quan hệ (NoSQL)', focus: 'Chọn đúng Document / Key-Value store theo mẫu đọc ghi', shared: false, labType: 'code_fix' },
        ],
      },
      {
        stage: 'Tầng 3',
        name: 'Thiết kế Dịch vụ & Tốc độ',
        concepts: [
          { title: 'Thiết kế REST API mạch lạc', focus: 'Tài nguyên, tính lũy đẳng và phiên bản hợp đồng', shared: true, labType: 'code_fix' },
          { title: 'Kiểm soát dữ liệu & Xử lý lỗi API', focus: 'Validation ranh giới, Serialization và mã lỗi chuẩn', shared: false, labType: 'code_fix' },
          { title: 'Kết nối Dịch vụ với Dữ liệu & Tối ưu Truy vấn', focus: 'Tránh N+1 query, quản lý Connection Pool', shared: false, labType: 'code_fix' },
          { title: 'Bộ nhớ đệm Redis & Trạng thái hệ thống', focus: 'Chiến lược TTL, Cache-Aside và tránh Cache Stampede', shared: true, labType: 'code_fix' },
        ],
      },
      {
        stage: 'Tầng 4',
        name: 'Bảo vệ Hệ thống Thực tế',
        concepts: [
          { title: 'Xác thực & Phân quyền (Session/JWT, RBAC)', focus: 'Quản lý phiên, thu hồi token và ranh giới vai trò', shared: true, labType: 'pr_review' },
          { title: 'Phòng thủ API & Giới hạn truy cập', focus: 'Chặn SQLi, Rate Limit và chính sách CORS an toàn', shared: true, labType: 'pr_review' },
        ],
      },
    ],
  },
  {
    slug: 'frontend',
    shortLabel: 'Frontend',
    title: 'Kỹ sư Frontend & Trải nghiệm Web',
    tagline: 'Làm chủ trình duyệt, luồng dữ liệu giao diện mượt mà và bảo vệ người dùng khỏi XSS/CSRF.',
    summary:
      'Làm chủ DOM, bất đồng bộ Event Loop, quản lý trạng thái, caching client và tối ưu Core Web Vitals.',
    outcome: 'Xây dựng ứng dụng Web phản hồi mượt mà, an toàn trước XSS/CSRF và đạt chuẩn hiệu năng.',
    labSummary: '7 Code Fix · 2 PR Review · 1 Incident',
    highlights: ['DOM & Event Loop', 'Fetching & Optimistic UI', 'XSS/CSRF & Web Vitals'],
    stages: [
      {
        stage: 'Tầng 1',
        name: 'Nền tảng Trình duyệt & Kết nối',
        concepts: [
          { title: 'Cách Internet vận hành (IP, DNS, TCP/UDP)', focus: 'Hiểu chuỗi DNS–TCP–TLS trước khi trang bắt đầu tải', shared: true, labType: 'code_fix' },
          { title: 'Cây giao diện DOM & Cơ chế Sự kiện', focus: 'Rendering Pipeline, Event Bubbling và tránh Reflow thừa', shared: false, labType: 'code_fix' },
        ],
      },
      {
        stage: 'Tầng 2',
        name: 'Giao tiếp & Bất đồng bộ',
        concepts: [
          { title: 'Giao thức Web HTTP & HTTPS', focus: 'Headers, Cache-Control, Content-Type và CORS Preflight', shared: true, labType: 'code_fix' },
          { title: 'Xử lý Bất đồng bộ JavaScript (Async/Await, Microtasks)', focus: 'Thứ tự Event Loop, Promise Race và hủy request cũ', shared: false, labType: 'code_fix' },
          { title: 'Kiến trúc Component & Quản lý Trạng thái Giao diện', focus: 'Luồng dữ liệu một chiều và tách bạch state hợp lý', shared: false, labType: 'code_fix' },
        ],
      },
      {
        stage: 'Tầng 3',
        name: 'Kết nối Dữ liệu & Trải nghiệm',
        concepts: [
          { title: 'Thiết kế REST API mạch lạc', focus: 'Đọc hiểu hợp đồng API và xử lý phân trang/lỗi gọn gàng', shared: true, labType: 'code_fix' },
          { title: 'Tải dữ liệu Client, Caching & Optimistic UI', focus: 'Stale-While-Revalidate, dedup request và rollback lỗi', shared: false, labType: 'code_fix' },
        ],
      },
      {
        stage: 'Tầng 4',
        name: 'An toàn & Hiệu năng Trình duyệt',
        concepts: [
          { title: 'Xác thực & Phân quyền (Session/JWT, RBAC)', focus: 'Bảo vệ phiên đăng nhập và phân luồng quyền trên UI', shared: true, labType: 'pr_review' },
          { title: 'Bảo mật Giao diện Web (XSS, CSRF, CSP)', focus: 'Làm sạch đầu vào, Cookie SameSite và Content Security Policy', shared: false, labType: 'pr_review' },
          { title: 'Tối ưu Hiệu năng Web & Core Web Vitals', focus: 'Code Splitting, Memoization và xử lý nghẽn LCP/INP', shared: false, labType: 'incident_triage' },
        ],
      },
    ],
  },
  {
    slug: 'devops',
    shortLabel: 'DevOps',
    title: 'Kỹ sư DevOps & Hạ tầng Đám mây',
    tagline: 'Đóng gói container sạch, tự động hóa CI/CD và giữ cụm dịch vụ luôn sẵn sàng phục hồi.',
    summary:
      'Đóng gói ứng dụng, cấu hình Reverse Proxy, tự động hóa CI/CD và điều phối cụm container tin cậy.',
    outcome: 'Đưa dịch vụ lên môi trường chạy thật an toàn, tự phục hồi và dễ kiểm soát lưu lượng.',
    labSummary: '3 Code Fix · 3 PR Review · 3 Incident',
    highlights: ['Docker & Bảo mật Non-Root', 'Nginx Proxy & CI/CD', 'Kubernetes & Rate Limit'],
    stages: [
      {
        stage: 'Tầng 1',
        name: 'Nền tảng Hệ thống & Mạng',
        concepts: [
          { title: 'Hệ điều hành, Tiến trình & Luồng xử lý', focus: 'Quản lý tiến trình nền, tín hiệu dừng sạch và tài nguyên', shared: true, labType: 'incident_triage' },
          { title: 'Cách Internet vận hành (IP, DNS, TCP/UDP)', focus: 'Định tuyến, cổng dịch vụ và kiểm tra kết nối tầng mạng', shared: true, labType: 'code_fix' },
        ],
      },
      {
        stage: 'Tầng 2',
        name: 'Lưu lượng Web & Đóng gói',
        concepts: [
          { title: 'Giao thức Web HTTP & HTTPS', focus: 'TLS termination, HTTP/2 và header chuyển tiếp chuẩn', shared: true, labType: 'code_fix' },
          { title: 'Đóng gói Ứng dụng với Container', focus: 'Namespaces/Cgroups, multi-stage build và non-root security', shared: true, labType: 'pr_review' },
        ],
      },
      {
        stage: 'Tầng 3',
        name: 'Điều phối Lưu lượng & CI/CD',
        concepts: [
          { title: 'Reverse Proxy, Cân bằng tải & Edge Caching', focus: 'Upstream healthcheck, timeout và phòng chống nghẽn cổ chai', shared: false, labType: 'incident_triage' },
          { title: 'Bộ nhớ đệm Redis & Trạng thái hệ thống', focus: 'Giữ trạng thái chia sẻ nhanh và giới hạn bộ nhớ cụm', shared: true, labType: 'code_fix' },
          { title: 'Tự động hóa Kiểm thử & Đường ống CI/CD', focus: 'Cổng kiểm chứng tự động, artifact tái lập và rollback an toàn', shared: false, labType: 'pr_review' },
        ],
      },
      {
        stage: 'Tầng 4',
        name: 'Cụm Dịch vụ & Bảo vệ Biên',
        concepts: [
          { title: 'Điều phối Cụm Container với Kubernetes', focus: 'Pods, Deployments, Readiness Probe và tự mở rộng HPA', shared: false, labType: 'incident_triage' },
          { title: 'Phòng thủ API & Giới hạn truy cập', focus: 'Rate limiting tại lớp biên và bảo vệ dịch vụ nội bộ', shared: true, labType: 'pr_review' },
        ],
      },
    ],
  },
  {
    slug: 'data_engineering',
    shortLabel: 'Data Engineering',
    title: 'Kỹ sư Dữ liệu & Đường ống Xử lý',
    tagline: 'Thiết kế kho dữ liệu chuẩn xác, đường ống Batch/Stream lũy đẳng và xử lý dữ liệu quy mô lớn.',
    summary:
      'Xây dựng mô hình dữ liệu phân tích, đường ống Batch/Stream lũy đẳng và bảo đảm chất lượng dữ liệu.',
    outcome: 'Thiết kế kho dữ liệu tin cậy, truy vết nguồn gốc rõ ràng và xử lý lệch dữ liệu phân tán.',
    labSummary: '3 Code Fix · 2 PR Review · 3 Incident',
    highlights: ['Star Schema & Batch ETL', 'Stream Exactly-Once & OLAP', 'Data Contracts & Skew'],
    stages: [
      {
        stage: 'Tầng 1',
        name: 'Nền tảng Hệ thống & Đọc ghi',
        concepts: [
          { title: 'Hệ điều hành, Tiến trình & Luồng xử lý', focus: 'Hiệu năng I/O đĩa, bộ nhớ đệm và xử lý song song', shared: true, labType: 'incident_triage' },
        ],
      },
      {
        stage: 'Tầng 2',
        name: 'Mô hình hóa & Đường ống Batch',
        concepts: [
          { title: 'Cơ sở dữ liệu Quan hệ & SQL chuẩn', focus: 'Truy vấn tổng hợp, cửa sổ phân tích và khóa toàn vẹn', shared: true, labType: 'code_fix' },
          { title: 'Mô hình hóa Dữ liệu Phân tích (Star Schema & SCD)', focus: 'Fact/Dimension, Grain chuẩn và lịch sử biến đổi chậm', shared: false, labType: 'code_fix' },
          { title: 'Đường ống Batch ETL/ELT & Tính Lũy đẳng', focus: 'Chạy lại an toàn (Idempotency) và cơ chế Backfill sạch', shared: false, labType: 'code_fix' },
        ],
      },
      {
        stage: 'Tầng 3',
        name: 'Dữ liệu Thời gian thực & Kho Cột',
        concepts: [
          { title: 'Xử lý Sự kiện & Dòng Dữ liệu Thời gian thực', focus: 'Watermark, dữ liệu đến muộn và ngữ nghĩa Exactly-Once', shared: false, labType: 'incident_triage' },
          { title: 'Kiến trúc Kho Dữ liệu & Lưu trữ Cột (OLAP)', focus: 'Columnar format, Partitioning và Clustering giảm chi phí quét', shared: false, labType: 'pr_review' },
        ],
      },
      {
        stage: 'Tầng 4',
        name: 'Tin cậy & Xử lý Phân tán',
        concepts: [
          { title: 'Chất lượng Dữ liệu, Data Contracts & Truy vết', focus: 'Kiểm tra schema, freshness và Data Lineage đầu cuối', shared: false, labType: 'pr_review' },
          { title: 'Xử lý Phân tán Quy mô lớn (Shuffle & Data Skew)', focus: 'Giảm Shuffle mạng và cân bằng phân vùng bị lệch khóa', shared: false, labType: 'incident_triage' },
        ],
      },
    ],
  },
  {
    slug: 'testing_qa',
    shortLabel: 'Testing & QA',
    title: 'Kỹ sư Đảm bảo Chất lượng & Độ tin cậy',
    tagline: 'Ngăn lỗi hồi quy từ hợp đồng API, kiểm thử container thực tế đến đo độ trễ p99 & SLO.',
    summary:
      'Kiểm chứng hệ thống từ kiểm thử đơn vị, hợp đồng dịch vụ đến chịu tải p95/p99 và mục tiêu SLO.',
    outcome: 'Phát hiện hồi quy sớm bằng container thực tế, làm chủ kiểm thử hỗn loạn và quan sát lỗi.',
    labSummary: '2 Code Fix · 4 PR Review · 2 Incident',
    highlights: ['Test Pyramid & Contract', 'Integration Containers', 'Load Chaos & SLO'],
    stages: [
      {
        stage: 'Tầng 1',
        name: 'Hiểu Giao thức & Hợp đồng Hệ thống',
        concepts: [
          { title: 'Giao thức Web HTTP & HTTPS', focus: 'Đọc chính xác mã trạng thái, header và chu kỳ request', shared: true, labType: 'code_fix' },
          { title: 'Thiết kế REST API mạch lạc', focus: 'Xác minh ranh giới tài nguyên, schema và mã lỗi trả về', shared: true, labType: 'code_fix' },
        ],
      },
      {
        stage: 'Tầng 2',
        name: 'Môi trường Sạch & Chiến lược Kiểm thử',
        concepts: [
          { title: 'Đóng gói Ứng dụng với Container', focus: 'Dựng môi trường phụ thuộc đồng nhất cho mọi lần chạy thử', shared: true, labType: 'pr_review' },
          { title: 'Chiến lược Kiểm thử (Test Pyramid & Boundary)', focus: 'Phân tầng Unit/Integration, kiểm thử biên và Mutation Testing', shared: false, labType: 'pr_review' },
        ],
      },
      {
        stage: 'Tầng 3',
        name: 'Hợp đồng Dịch vụ & Tích hợp Thực tế',
        concepts: [
          { title: 'Kiểm thử Hợp đồng Dịch vụ (Contract Testing)', focus: 'Ngăn phá vỡ giao tiếp giữa dịch vụ phát và dịch vụ tiêu thụ', shared: false, labType: 'pr_review' },
          { title: 'Kiểm thử Tích hợp Thực tế với Container', focus: 'Chạy với dữ liệu thật, kiểm soát bài thử chập chờn (flaky)', shared: false, labType: 'pr_review' },
        ],
      },
      {
        stage: 'Tầng 4',
        name: 'Chịu tải, Hỗn loạn & Độ tin cậy',
        concepts: [
          { title: 'Kiểm thử Chịu tải, Độ trễ p95/p99 & Hỗn loạn', focus: 'Đo ngưỡng bão hòa tải và tiêm lỗi để kiểm chứng phục hồi', shared: false, labType: 'incident_triage' },
          { title: 'Giám sát Nhật ký, Chỉ số & Mục tiêu Độ tin cậy (SLO)', focus: 'Thiết lập Logs, Metrics, Traces và ngân sách lỗi SLI/SLO', shared: false, labType: 'incident_triage' },
        ],
      },
    ],
  },
]

export const SHARED_BRIDGE_TOPICS = [
  {
    id: 'network',
    label: 'Mạng & Internet',
    note: 'Hiểu rõ DNS, TCP và độ trễ gói tin giúp bạn làm chủ từ gọi API phía Client đến gỡ lỗi hạ tầng.',
    tracks: ['Backend', 'Frontend', 'DevOps'],
  },
  {
    id: 'os',
    label: 'Hệ điều hành & Tiến trình',
    note: 'Nền tảng CPU, bộ nhớ và luồng I/O dùng chung cho thiết kế dịch vụ chịu tải, vận hành container và xử lý dữ liệu.',
    tracks: ['Backend', 'DevOps', 'Data Engineering'],
  },
  {
    id: 'http',
    label: 'Giao thức HTTP & HTTPS',
    note: 'Cầu nối trực tiếp giúp kỹ sư máy chủ, giao diện, hạ tầng và kiểm thử đọc chung một bản tin truyền tải.',
    tracks: ['Backend', 'Frontend', 'DevOps', 'Testing & QA'],
  },
  {
    id: 'sql',
    label: 'CSDL Quan hệ & SQL',
    note: 'Nắm vững chuẩn hóa bảng và truy vấn SQL giúp liên thông tức thì giữa xây dịch vụ Backend và phân tích Data Engineering.',
    tracks: ['Backend', 'Data Engineering'],
  },
  {
    id: 'container',
    label: 'Đóng gói Container',
    note: 'Kỹ năng mở khóa song song lộ trình phát hành hạ tầng lẫn dựng môi trường kiểm thử tích hợp sạch.',
    tracks: ['DevOps', 'Testing & QA'],
  },
  {
    id: 'api',
    label: 'Thiết kế REST API',
    note: 'Hợp đồng giao tiếp chuẩn giúp đội Backend, Frontend và Testing & QA phối hợp không lệch quy ước.',
    tracks: ['Backend', 'Frontend', 'Testing & QA'],
  },
] as const

export const ABOUT_MANIFESTO = [
  {
    number: '01',
    title: 'Hiểu bản chất trước khi học thuộc cú pháp',
    body: 'Công cụ và framework thay đổi nhanh, nhưng tư duy về dòng chảy dữ liệu, giới hạn hệ thống và đánh đổi kiến trúc luôn bền vững.',
  },
  {
    number: '02',
    title: 'Năng lực thật phải vượt qua kiểm chứng thực tế',
    body: 'Không có nút đánh dấu hoàn thành dễ dãi: mỗi cột mốc đều đòi hỏi đọc hiểu Playbook, lập luận qua 5 tầng và vượt qua Lab kiểm thử độc lập.',
  },
  {
    number: '03',
    title: 'Học thích ứng theo nhịp hiểu, không chạy đua đồng loạt',
    body: 'Mỗi kỹ sư xuất phát từ một nền tảng riêng. Lộ trình cần co giãn theo điểm mạnh đã có, lỗ hổng thật và độ bền trí nhớ theo thời gian.',
  },
] as const
