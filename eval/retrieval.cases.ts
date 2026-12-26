import type { Level } from '../src/agent/questionBank'

// Each row describes three distinct information needs, junior through senior.
// Relevance labels are fixed question numbers, independent of the scoring implementation.
type Target = [number[], string, string]
const groups: [string, Target, Target, Target][] = [
  [
    'frontend',
    [[8], 'طراحی با دسترس‌پذیری', 'Build for accessibility'],
    [[11, 16], 'بهینه‌سازی عملکرد صفحه', 'Tune page performance'],
    [[23], 'پشتیبانی از مرور آفلاین', 'Support offline browsing'],
  ],
  [
    'backend',
    [[6], 'مدیریت صف پیام', 'Manage worker queues'],
    [[15], 'مدیریت همزمانی در سرویس', 'Handle service concurrency'],
    [[23], 'تاب‌آوری در برابر خرابی', 'Improve service resilience'],
  ],
  [
    'fullstack',
    [[7], 'ارتباط بلادرنگ با وب‌سوکت', 'Real-time WebSocket connections'],
    [[16], 'امنیت بارگذاری فایل', 'Secure file uploads'],
    [[22], 'مشاهده‌پذیری در سرویس‌ها', 'Service observability'],
  ],
  [
    'react',
    [[4], 'مدیریت فرم ورود', 'Build sign-in forms'],
    [[10], 'جلوگیری از رندرهای غیرضروری فرزند', 'Prevent unnecessary renders of children'],
    [[22], 'رندر سمت سرور در برنامه', 'Support SSR in the app'],
  ],
  [
    'node',
    [[8], 'پردازش جریان داده', 'Handle data streams'],
    [[13], 'ذخیره‌سازی در MongoDB', 'Persist with MongoDB'],
    [[23], 'رفع نشت حافظه در سرویس', 'Debug memory leaks'],
  ],
  [
    'python',
    [[8], 'نوشتن تست خودکار', 'Automated testing'],
    [[12], 'توسعه وب با جنگو', 'Develop Django applications'],
    [[25], 'پروفایل‌گیری از کد کند', 'Profiling slow code'],
  ],
  [
    'java',
    [[5], 'مدیریت وابستگی در اسپرینگ', 'Spring dependency management'],
    [[14], 'تست واحد با JUnit', 'Write JUnit tests'],
    [[20], 'پردازش پیام با کافکا', 'Kafka message processing'],
  ],
  [
    'dotnet',
    [[4], 'پرس‌وجو با LINQ', 'Query collections with LINQ'],
    [[9, 13], 'کار با داده در EF Core', 'Data access with Entity Framework'],
    [[24], 'ارتباط سرویس‌ها با HTTP', 'HTTP client behavior'],
  ],
  [
    'android',
    [[7], 'ذخیره محلی با Room', 'Local data with Room'],
    [[11], 'کار غیرهمگام با کوروتین', 'Asynchronous work with coroutines'],
    [[24], 'جلوگیری از نشت حافظه', 'Prevent memory leaks'],
  ],
  [
    'ios',
    [[4], 'ساخت رابط با SwiftUI', 'SwiftUI interface development'],
    [[12], 'مدیریت درخواست شبکه', 'Handle network requests'],
    [[25], 'معماری برنامه موبایل', 'Mobile app architecture'],
  ],
  [
    'devops',
    [[1, 6], 'ساخت کانتینر با داکر', 'Build Docker containers'],
    [[9, 13], 'اجرای سرویس روی کوبرنتیز', 'Run workloads on Kubernetes'],
    [[18], 'بازیابی پس از بحران', 'Disaster recovery planning'],
  ],
  [
    'cloud',
    [[6], 'اجرای تابع بدون سرور', 'Run serverless functions'],
    [[14], 'پایش منابع ابری', 'Cloud resource monitoring'],
    [[24], 'طراحی شبکه بین مناطق', 'Regional networking design'],
  ],
  [
    'dataeng',
    [[5], 'زمان‌بندی با ایرفلو', 'Airflow scheduling'],
    [[10], 'پردازش داده با اسپارک', 'Process datasets with Spark'],
    [[18, 23], 'پردازش جریانی رویدادها', 'Streaming event pipelines'],
  ],
  [
    'datasci',
    [[7], 'ساخت مدل رگرسیون', 'Fit a regression model'],
    [[12], 'اعتبارسنجی پیش‌بینی', 'Prediction validation'],
    [[19], 'بررسی علیت در داده‌ها', 'Study causality in data'],
  ],
  [
    'ai',
    [[2], 'ساخت بردار معنایی از متن', 'Use text embeddings'],
    [[9, 16], 'تولید با بازیابی اسناد', 'Build RAG pipelines'],
    [[18, 19, 24], 'بهبود سرعت استنتاج', 'Optimize inference speed'],
  ],
  [
    'ml',
    [[7], 'طراحی شبکه عصبی', 'Design neural networks'],
    [[16], 'آموزش مدل در مقیاس بالا', 'Large scale training'],
    [[20, 25], 'سرو مدل در محیط عملیاتی', 'Production model serving'],
  ],
  [
    'dba',
    [[5], 'پشتیبان‌گیری از داده', 'Database backup procedures'],
    [[11], 'مشکل قفل‌گذاری در جدول', 'Table locking issues'],
    [[20], 'توزیع داده با شاردینگ', 'Distribute data using sharding'],
  ],
  [
    'qa',
    [[6], 'آزمون قرارداد API', 'Check API contracts'],
    [[15], 'آزمون با صفحه‌خوان', 'Accessibility checks'],
    [[18], 'ارزیابی کارایی سامانه', 'System performance testing'],
  ],
  [
    'architect',
    [[4], 'طراحی حافظه نهان', 'Design caching layers'],
    [[13], 'مرزبندی ریزسرویس', 'Boundaries for microservices'],
    [[19], 'معماری پرداخت آنلاین', 'Online payments architecture'],
  ],
  [
    'design',
    [[2, 8], 'نمونه‌سازی با فیگما', 'Prototype in Figma'],
    [[12], 'چیدمان راست به چپ', 'Support RTL layouts'],
    [[18, 22], 'توسعه سیستم طراحی', 'Maintain design systems'],
  ],
]
const levels: Level[] = ['junior', 'mid', 'senior']
export const retrievalCases = groups.flatMap(([role, ...targets]) =>
  targets.map(([ids, fa, en], index) => ({
    role,
    level: levels[index],
    fa,
    en,
    relevant: ids.map((id) => role + '-' + String(id).padStart(2, '0')),
  })),
)
