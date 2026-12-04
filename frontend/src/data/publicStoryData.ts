export type HeroStoryId = 'student' | 'switcher' | 'engineer'

export interface HeroStoryProfile {
  id: HeroStoryId
  label: string
  personaNote: string
  nextTitle: string
  nextReason: string
  stages: Array<{
    title: string
    stageNote: string
    state: 'grown' | 'active' | 'next' | 'seed'
  }>
  upcomingTitles: string[]
}

export const HERO_STORIES: HeroStoryProfile[] = [
  {
    id: 'student',
    label: 'Mới bắt đầu',
    personaNote: 'Bạn vừa bước vào Kỹ thuật Phần mềm và chưa biết học từ đâu để không hổng gốc.',
    nextTitle: 'Cách Internet và Mạng máy tính kết nối',
    nextReason: 'Mở khóa nền tảng gốc rễ giúp mọi bài học về Web và API phía sau trở nên dễ hiểu.',
    stages: [
      { title: 'Tư duy Mạng & Internet', stageNote: 'Bước khởi đầu gợi ý', state: 'active' },
      { title: 'Hệ điều hành cơ bản', stageNote: 'Sẵn sàng khám phá', state: 'next' },
      { title: 'Giao thức Web HTTP', stageNote: 'Mở sau khi vững Mạng', state: 'seed' },
      { title: 'Thiết kế API chuẩn', stageNote: 'Chặng thực hành kế tiếp', state: 'seed' },
    ],
    upcomingTitles: ['Mạng & Internet', 'Giao thức HTTP', 'Thiết kế REST API'],
  },
  {
    id: 'switcher',
    label: 'Đã biết SQL cơ bản',
    personaNote: 'Bạn đã viết được truy vấn cơ bản nhưng hay lúng túng khi hệ thống chạy đồng thời.',
    nextTitle: 'An toàn Giao dịch & Tối ưu Truy vấn',
    nextReason: 'Bạn đã vượt qua phần SQL nền tảng; bước này nối liền kiến thức dữ liệu sang xây dựng dịch vụ.',
    stages: [
      { title: 'Hệ điều hành cơ bản', stageNote: 'Đã vững vàng', state: 'grown' },
      { title: 'Dữ liệu & SQL nền tảng', stageNote: 'Đã vững vàng', state: 'grown' },
      { title: 'Giao dịch & Chỉ mục DB', stageNote: 'Bước tốt nhất lúc này', state: 'active' },
      { title: 'Kết nối Dịch vụ & Dữ liệu', stageNote: 'Chờ mở khóa', state: 'seed' },
    ],
    upcomingTitles: ['Giao dịch & Chỉ mục', 'Thiết kế REST API', 'Tối ưu truy vấn'],
  },
  {
    id: 'engineer',
    label: 'Chuẩn bị làm Backend',
    personaNote: 'Bạn đã nắm giao thức Web và muốn tự tay thiết kế hệ thống an toàn, chịu tải tốt.',
    nextTitle: 'Thiết kế API Bền vững & Bảo mật',
    nextReason: 'Cột mốc này liên thông trực tiếp kiến thức Web sang Backend và Frontend thực chiến.',
    stages: [
      { title: 'Tư duy Mạng & Internet', stageNote: 'Đã vững vàng', state: 'grown' },
      { title: 'Giao thức Web HTTP', stageNote: 'Đã vững vàng', state: 'grown' },
      { title: 'Thiết kế REST API', stageNote: 'Đang ưu tiên hôm nay', state: 'active' },
      { title: 'Xác thực & Bảo vệ Dịch vụ', stageNote: 'Chặng kế tiếp', state: 'seed' },
    ],
    upcomingTitles: ['Thiết kế REST API', 'Kiểm tra dữ liệu đầu vào', 'Xác thực & Phân quyền'],
  },
]

export const LEARNER_CHALLENGES = [
  {
    index: '01',
    title: 'Học nhảy cóc dễ mất gốc',
    body: 'Rất nhiều người mới vội vàng làm ứng dụng ngay khi chưa hiểu dòng chảy dữ liệu, để rồi kẹt cứng mỗi khi gặp lỗi thật.',
  },
  {
    index: '02',
    title: 'Học xong rồi nhanh quên',
    body: 'Kiến thức mới cần được gợi nhắc đúng khoảnh khắc trí nhớ bắt đầu mờ đi, thay vì dồn hết vào một buổi rồi bỏ bẵng.',
  },
  {
    index: '03',
    title: 'Xem nhiều nhưng khó tự viết',
    body: 'Đọc qua bài giảng hay xem video chỉ tạo cảm giác quen mắt; năng lực thật chỉ nảy nở khi bạn tự giải thích và tự sửa mã.',
  },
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
    title: 'Bắt đầu từ đúng chỗ bạn đang đứng',
    subtitle: 'Không ép học lại những phần đã biết',
    description:
      'Một cuộc khảo sát ngắn giúp phác họa bức tranh năng lực hiện tại qua 5 mảng kỹ năng, mở sẵn những phần bạn đã vững và chỉ giữ lại đúng khoảng trống cần lấp.',
    takeaway: 'Tiết kiệm thời gian, đi thẳng vào phần mang lại tiến bộ rõ nhất.',
  },
  {
    id: 'visualize',
    step: 'Chặng 02',
    title: 'Hiểu bản chất qua sơ đồ chuyển động',
    subtitle: 'Nhìn thấy dòng chảy trước khi học thuộc',
    description:
      'Mỗi khái niệm mở đầu bằng bài đọc cô đọng kèm sơ đồ tương tác cho phép bạn bấm qua từng nhịp hoạt động lẫn tình huống sự cố thực tế.',
    takeaway: 'Trả lời câu hỏi nhanh trước khi mở bài thử thách, chấm dứt học lướt.',
  },
  {
    id: 'dialogue',
    step: 'Chặng 03',
    title: 'Đào sâu tư duy cùng Gia sư gợi mở',
    subtitle: 'Từ nhận diện khái niệm đến phân tích đánh đổi',
    description:
      'Thay vì khoanh trắc nghiệm may rủi, bạn đi qua 5 mức câu hỏi tăng dần. Khi câu trả lời còn thiếu ý, gia sư chỉ gợi hướng suy nghĩ để bạn tự hoàn thiện.',
    takeaway: 'Rèn thói quen lập luận kỹ thuật mạch lạc như khi phỏng vấn thật.',
  },
  {
    id: 'practice',
    step: 'Chặng 04',
    title: 'Thực hành sửa lỗi trong phòng Lab riêng',
    subtitle: 'Chạm tay vào đoạn mã gần với công việc thực tế',
    description:
      'Mỗi bài thực hành đặt bạn vào một tình huống có vấn đề rõ ràng: truy vấn chậm, lỗi xử lý đồng thời hay lỗ hổng an toàn. Hoàn thành trọn vẹn bộ kiểm thử mới mở khóa mức làm chủ.',
    takeaway: 'Gắn chặt lý thuyết đã hiểu với khả năng tự tay xử lý sự cố.',
  },
]

export const ADAPTIVE_SITUATIONS = [
  {
    id: 'stuck',
    label: 'Khi bạn gặp một khái niệm quá khó',
    learnerSignal: 'Trả lời chưa trọn vẹn ở mức phân tích tình huống thực tế.',
    plumoraResponse: 'Hệ thống không phạt nặng hay đẩy bạn đi tiếp vội vàng.',
    nextSteps: [
      'Gia sư chỉ ra phần kiến thức nền cần đọc lại để nối mạch hiểu.',
      'Gợi ý quay về chặng ôn ngắn thay vì mở bài nâng cao quá sức.',
      'Giữ trọn thành tích cao nhất bạn từng đạt ở chủ đề này.',
    ],
  },
  {
    id: 'rusty',
    label: 'Khi lâu ngày bạn chưa ôn lại bài cũ',
    learnerSignal: 'Độ bền ghi nhớ tự nhiên giảm dần sau nhiều ngày không chạm tới.',
    plumoraResponse: 'Nhắc nhẹ đúng lúc trước khi kiến thức rơi khỏi trí nhớ.',
    nextSteps: [
      'Tạo một phiên ôn nhanh chỉ khoảng 3 phút với một tình huống trọng tâm.',
      'Không bắt bạn làm lại cả bài kiểm tra dài dòng.',
      'Giãn chu kỳ nhắc ôn ra xa hơn mỗi lần bạn nhớ lại vững vàng.',
    ],
  },
  {
    id: 'ready',
    label: 'Khi bạn vừa chinh phục một cột mốc mới',
    learnerSignal: 'Hiểu sâu bản chất và vượt qua 100% bài thực hành trong phòng Lab.',
    plumoraResponse: 'Những nhánh kiến thức kế tiếp tự động mở sáng trên bản đồ.',
    nextSteps: [
      'Tự động đồng bộ phần kiến thức chung sang các hướng nghề nghiệp liên quan.',
      'Đề xuất chặng học tiếp theo phù hợp nhất với mục tiêu bạn đã chọn.',
      'Ghi nhận độ bền trí nhớ mới để đồng hành lâu dài.',
    ],
  },
] as const

export interface CareerTrackStory {
  slug: 'backend' | 'frontend' | 'devops' | 'data_engineering' | 'testing_qa'
  shortLabel: string
  title: string
  summary: string
  outcome: string
  stages: Array<{
    stage: string
    name: string
    concepts: Array<{
      title: string
      focus: string
      shared: boolean
    }>
  }>
}

export const CAREER_TRACKS: CareerTrackStory[] = [
  {
    slug: 'backend',
    shortLabel: 'Backend',
    title: 'Kỹ sư Backend & Hệ thống Phân tán',
    summary: 'Từ nền tảng mạng và cơ sở dữ liệu đến xây dựng dịch vụ bền vững, bảo mật và chịu tải cao.',
    outcome: 'Tự tin thiết kế dịch vụ Web, tối ưu dữ liệu và bảo vệ hệ thống trước sự cố.',
    stages: [
      {
        stage: 'Tầng 1',
        name: 'Gốc rễ máy tính & Mạng',
        concepts: [
          { title: 'Cách Internet vận hành (IP, DNS, TCP/UDP)', focus: 'Hiểu đường đi của từng gói tin', shared: true },
          { title: 'Hệ điều hành, Tiến trình & Luồng xử lý', focus: 'Nền tảng CPU, bộ nhớ và đồng thời', shared: true },
        ],
      },
      {
        stage: 'Tầng 2',
        name: 'Giao tiếp Web & Dữ liệu',
        concepts: [
          { title: 'Giao thức Web HTTP & HTTPS', focus: 'Chu kỳ Request–Response an toàn', shared: true },
          { title: 'Cơ sở dữ liệu Quan hệ & SQL chuẩn', focus: 'Thiết kế bảng và truy vấn chuẩn xác', shared: true },
          { title: 'An toàn Giao dịch & Đánh chỉ mục DB', focus: 'Tránh sai lệch dữ liệu và tăng tốc truy vấn', shared: false },
          { title: 'Cơ sở dữ liệu Phi quan hệ (NoSQL)', focus: 'Chọn đúng mô hình lưu trữ cho từng bài toán', shared: false },
        ],
      },
      {
        stage: 'Tầng 3',
        name: 'Thiết kế Dịch vụ & Tốc độ',
        concepts: [
          { title: 'Thiết kế REST API mạch lạc', focus: 'Quy ước tài nguyên và hợp đồng giao tiếp', shared: true },
          { title: 'Kiểm soát dữ liệu & Xử lý lỗi API', focus: 'Giữ giao tiếp rõ ràng, không rò rỉ lỗi nội bộ', shared: false },
          { title: 'Kết nối Dịch vụ với Dữ liệu hiệu quả', focus: 'Tránh nghẽn truy vấn khi lượng người dùng tăng', shared: false },
          { title: 'Bộ nhớ đệm Redis & Trạng thái hệ thống', focus: 'Giảm tải cho dữ liệu gốc và phản hồi tức thì', shared: true },
        ],
      },
      {
        stage: 'Tầng 4',
        name: 'Bảo vệ Hệ thống Thực tế',
        concepts: [
          { title: 'Xác thực & Phân quyền người dùng', focus: 'Phiên đăng nhập an toàn và ranh giới vai trò', shared: true },
          { title: 'Phòng thủ API & Giới hạn truy cập', focus: 'Chặn tấn công phổ biến và bảo vệ hạ tầng', shared: false },
        ],
      },
    ],
  },
  {
    slug: 'frontend',
    shortLabel: 'Frontend',
    title: 'Kỹ sư Frontend & Trải nghiệm Web',
    summary: 'Làm chủ trình duyệt, luồng dữ liệu giao diện và tối ưu tốc độ hiển thị cho người dùng cuối.',
    outcome: 'Xây dựng ứng dụng Web phản hồi mượt mà, an toàn và kết nối chặt chẽ với dịch vụ.',
    stages: [
      {
        stage: 'Tầng 1',
        name: 'Nền tảng Trình duyệt & Kết nối',
        concepts: [
          { title: 'Cách Internet vận hành (IP, DNS, TCP/UDP)', focus: 'Hiểu điều gì xảy ra khi gõ địa chỉ Web', shared: true },
          { title: 'Cây giao diện DOM & Cơ chế Sự kiện', focus: 'Cách trình duyệt dựng và cập nhật trang', shared: false },
        ],
      },
      {
        stage: 'Tầng 2',
        name: 'Giao tiếp & Bất đồng bộ',
        concepts: [
          { title: 'Giao thức Web HTTP & HTTPS', focus: 'Hiểu header, cache và trạng thái phản hồi', shared: true },
          { title: 'Xử lý Bất đồng bộ & Hàng đợi sự kiện', focus: 'Giữ giao diện luôn mượt khi chờ dữ liệu', shared: false },
          { title: 'Quản lý Trạng thái Giao diện Hiện đại', focus: 'Đồng bộ dữ liệu gọn gàng giữa các màn hình', shared: false },
        ],
      },
      {
        stage: 'Tầng 3',
        name: 'Hiệu năng & Kết nối Dữ liệu',
        concepts: [
          { title: 'Thiết kế REST API mạch lạc', focus: 'Phối hợp chuẩn xác giữa giao diện và máy chủ', shared: true },
          { title: 'Tối ưu Tốc độ tải & Hiển thị Trang', focus: 'Giảm giật lag và rút ngắn thời gian chờ', shared: false },
          { title: 'Khả năng Tiếp cận & Chuẩn Giao diện', focus: 'Mọi người dùng đều thao tác thuận tiện', shared: false },
        ],
      },
      {
        stage: 'Tầng 4',
        name: 'An toàn Phía Người dùng',
        concepts: [
          { title: 'Xác thực & Phân quyền người dùng', focus: 'Giữ phiên làm việc an toàn trên trình duyệt', shared: true },
          { title: 'Phòng chống Lỗ hổng Giao diện (XSS/CSRF)', focus: 'Bảo vệ người dùng khỏi mã độc và giả mạo', shared: false },
        ],
      },
    ],
  },
  {
    slug: 'devops',
    shortLabel: 'DevOps',
    title: 'Kỹ sư DevOps & Hạ tầng Đám mây',
    summary: 'Đóng gói, tự động hóa phát hành và quan sát sức khỏe hệ thống khi vận hành thực tế.',
    outcome: 'Đưa sản phẩm từ máy cá nhân lên môi trường chạy thật an toàn và dễ theo dõi.',
    stages: [
      {
        stage: 'Tầng 1',
        name: 'Môi trường Hệ thống',
        concepts: [
          { title: 'Cách Internet vận hành (IP, DNS, TCP/UDP)', focus: 'Nền tảng định tuyến và phân giải mạng', shared: true },
          { title: 'Hệ điều hành, Tiến trình & Luồng xử lý', focus: 'Quản lý tài nguyên và tiến trình chạy nền', shared: true },
          { title: 'Hệ điều hành Linux & Dòng lệnh Thực chiến', focus: 'Làm chủ quyền truy cập, nhật ký và tự động hóa', shared: false },
        ],
      },
      {
        stage: 'Tầng 2',
        name: 'Đóng gói & Lưu lượng',
        concepts: [
          { title: 'Giao thức Web HTTP & HTTPS', focus: 'Hiểu chứng chỉ và đường truyền dịch vụ', shared: true },
          { title: 'Đóng gói Ứng dụng với Container', focus: 'Môi trường chạy đồng nhất mọi nơi', shared: false },
        ],
      },
      {
        stage: 'Tầng 3',
        name: 'Điều phối & Tự động hóa',
        concepts: [
          { title: 'Điều phối Cụm Container Quy mô lớn', focus: 'Tự phục hồi và mở rộng theo lưu lượng', shared: false },
          { title: 'Quy trình Kiểm thử & Phát hành Tự động', focus: 'Đưa thay đổi ra môi trường thật không gián đoạn', shared: false },
          { title: 'Bộ nhớ đệm Redis & Trạng thái hệ thống', focus: 'Quản lý dữ liệu tốc độ cao trong cụm dịch vụ', shared: true },
        ],
      },
      {
        stage: 'Tầng 4',
        name: 'Quan sát & Độ tin cậy',
        concepts: [
          { title: 'Giám sát Nhật ký, Chỉ số & Truy vết Lỗi', focus: 'Phát hiện sớm nút thắt trước khi người dùng gặp sự cố', shared: false },
        ],
      },
    ],
  },
  {
    slug: 'data_engineering',
    shortLabel: 'Data Engineering',
    title: 'Kỹ sư Dữ liệu & Đường ống Xử lý',
    summary: 'Xây dựng luồng thu thập, làm sạch và phân tích dữ liệu tin cậy ở quy mô lớn.',
    outcome: 'Thiết kế kho dữ liệu và đường ống chuyển hóa thông tin sạch sẽ, ổn định.',
    stages: [
      {
        stage: 'Tầng 1',
        name: 'Nền tảng Lưu trữ',
        concepts: [
          { title: 'Hệ điều hành, Tiến trình & Luồng xử lý', focus: 'Hiểu hiệu năng đọc ghi và xử lý song song', shared: true },
          { title: 'Cơ sở dữ liệu Quan hệ & SQL chuẩn', focus: 'Nền tảng mô hình hóa dữ liệu có cấu trúc', shared: true },
        ],
      },
      {
        stage: 'Tầng 2',
        name: 'Mô hình hóa & Kho Dữ liệu',
        concepts: [
          { title: 'Mô hình hóa Dữ liệu Chuyên sâu', focus: 'Tổ chức dữ liệu rõ nghĩa cho phân tích', shared: false },
          { title: 'Phân tích SQL & Kho Dữ liệu Hiện đại', focus: 'Truy vấn tổng hợp nhanh trên dữ liệu lớn', shared: false },
        ],
      },
      {
        stage: 'Tầng 3',
        name: 'Đường ống & Xử lý Luồng',
        concepts: [
          { title: 'Xây dựng Đường ống Dữ liệu Bền vững', focus: 'Thu thập, biến đổi và tự phục hồi khi lỗi', shared: false },
          { title: 'Xử lý Sự kiện & Dòng Dữ liệu Thời gian thực', focus: 'Phản ứng tức thì trước biến động mới', shared: false },
        ],
      },
      {
        stage: 'Tầng 4',
        name: 'Tin cậy & Quản trị Dữ liệu',
        concepts: [
          { title: 'Kiểm soát Chất lượng & Truy vết Dữ liệu', focus: 'Đảm bảo số liệu luôn chính xác trước khi ra quyết định', shared: false },
        ],
      },
    ],
  },
  {
    slug: 'testing_qa',
    shortLabel: 'Testing & QA',
    title: 'Kỹ sư Đảm bảo Chất lượng Phần mềm',
    summary: 'Bảo vệ chất lượng sản phẩm từ tầng đơn vị mã nguồn đến kiểm thử tự động toàn diện.',
    outcome: 'Phát hiện lỗi sớm, tự động hóa kiểm chứng và đồng hành cùng đội ngũ phát hành.',
    stages: [
      {
        stage: 'Tầng 1',
        name: 'Hiểu Đường đi Sản phẩm',
        concepts: [
          { title: 'Giao thức Web HTTP & HTTPS', focus: 'Đọc hiểu chính xác các trao đổi giữa client và server', shared: true },
          { title: 'Cơ sở dữ liệu Quan hệ & SQL chuẩn', focus: 'Kiểm chứng tính đúng đắn trực tiếp ở tầng dữ liệu', shared: true },
        ],
      },
      {
        stage: 'Tầng 2',
        name: 'Tư duy Kiểm thử & Hợp đồng',
        concepts: [
          { title: 'Chiến lược Kiểm thử từ Đơn vị đến Tích hợp', focus: 'Thiết kế bộ kiểm thử gọn, trúng điểm yếu', shared: false },
          { title: 'Thiết kế REST API mạch lạc', focus: 'Kiểm tra ranh giới dữ liệu và hợp đồng dịch vụ', shared: true },
        ],
      },
      {
        stage: 'Tầng 3',
        name: 'Tự động hóa Toàn trình',
        concepts: [
          { title: 'Kiểm thử Tự động Trình duyệt Đầu cuối', focus: 'Xác nhận luồng người dùng thật không hồi quy', shared: false },
          { title: 'Đóng gói Ứng dụng với Container', focus: 'Dựng môi trường kiểm thử sạch mỗi lần chạy', shared: true },
        ],
      },
      {
        stage: 'Tầng 4',
        name: 'Kiểm thử Chịu tải & Bền bỉ',
        concepts: [
          { title: 'Đánh giá Hiệu năng & Sức chịu tải Hệ thống', focus: 'Tìm ngưỡng giới hạn trước khi mở rộng người dùng', shared: false },
        ],
      },
    ],
  },
]

export const SHARED_BRIDGE_TOPICS = [
  {
    id: 'network',
    label: 'Mạng & Giao thức HTTP',
    note: 'Nắm vững một lần là bạn đã đi trước ở cả Backend, Frontend lẫn vận hành hệ thống.',
    tracks: ['Backend', 'Frontend', 'DevOps', 'Testing & QA'],
  },
  {
    id: 'sql',
    label: 'Cơ sở dữ liệu & SQL',
    note: 'Kiến thức nền chung giúp hiểu dữ liệu ở Backend, xây đường ống Data lẫn kiểm chứng lỗi QA.',
    tracks: ['Backend', 'Data Engineering', 'Testing & QA'],
  },
  {
    id: 'api',
    label: 'Thiết kế REST API',
    note: 'Cầu nối trực tiếp giúp đội giao diện, đội máy chủ và đội kiểm thử nói chung một ngôn ngữ.',
    tracks: ['Backend', 'Frontend', 'Testing & QA'],
  },
  {
    id: 'container',
    label: 'Đóng gói Container',
    note: 'Kỹ năng mở khóa cả lộ trình triển khai hệ thống lẫn tự động hóa môi trường kiểm thử.',
    tracks: ['DevOps', 'Testing & QA'],
  },
] as const

export const ABOUT_MANIFESTO = [
  {
    number: '01',
    title: 'Hiểu bản chất trước khi ghi nhớ cú pháp',
    body: 'Công nghệ thay đổi từng năm, nhưng tư duy về dòng chảy dữ liệu, đánh đổi thiết kế và xử lý sự cố luôn ở lại rất lâu.',
  },
  {
    number: '02',
    title: 'Tiến độ thật được đo bằng thực hành',
    body: 'Không có nút đánh dấu hoàn thành dễ dãi. Mọi cột mốc đều đi kèm giải thích bằng lời của chính bạn và bài sửa mã thực tế.',
  },
  {
    number: '03',
    title: 'Học tập không phải cuộc đua giống nhau',
    body: 'Mỗi người xuất phát từ một nền tảng khác nhau. Con đường học cần co giãn theo nhịp hiểu, quỹ thời gian và trí nhớ riêng của bạn.',
  },
] as const

export const ABOUT_PORTAL_ROLES = [
  {
    role: 'Dành cho Người học',
    title: 'Không gian học tập thích ứng',
    description:
      'Định vị năng lực ban đầu, theo dõi bản đồ trưởng thành cá nhân, đọc bài giảng trực quan, đối thoại với Gia sư gợi mở và luyện tập sửa mã.',
    ctaLabel: 'Vào học ngay',
    ctaPath: '/login',
    accent: 'primary' as const,
  },
  {
    role: 'Dành cho Chuyên gia',
    title: 'Xưởng biên soạn học liệu',
    description:
      'Thiết kế bản đồ kiến thức liên thông, soạn sơ đồ minh họa chuyển động, xây dựng thang câu hỏi 5 tầng và bài tập thực hành.',
    ctaLabel: 'Vào cổng Chuyên gia',
    ctaPath: '/expert/login',
    accent: 'secondary' as const,
  },
  {
    role: 'Dành cho Quản trị viên',
    title: 'Trung tâm theo dõi chất lượng',
    description:
      'Quan sát mức độ phù hợp của gợi ý, quản lý phân quyền người dùng và đảm bảo chất lượng trải nghiệm học tập toàn hệ thống.',
    ctaLabel: 'Vào cổng Quản trị',
    ctaPath: '/admin/login',
    accent: 'secondary' as const,
  },
] as const
