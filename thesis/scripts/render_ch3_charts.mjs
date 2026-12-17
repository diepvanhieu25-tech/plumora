import fs from 'node:fs';
import path from 'node:path';
import { createRequire } from 'node:module';

const require = createRequire('/home/diepvanhieu/workspace/plumora/frontend/package.json');
const { chromium } = require('playwright');

const CHARTS_SRC_DIR = '/home/diepvanhieu/workspace/plumora/docs/assets/charts';
const CHARTS_OUT_DIR = '/home/diepvanhieu/workspace/plumora/thesis/assets/charts';

const CHARTS = [
  {
    src: 'fig5_training_learning_curve_3seeds.svg',
    out: 'fig_3_02_training_curve_3seeds.png',
    replacements: [
      [
        'Fig 5. CleanRL Maskable GNN-PPO Learning Curve &amp; Critic Convergence (v6.1.0)',
        'Đường cong Huấn luyện GNN-PPO (3 Hạt giống) và Hội tụ Critic R²',
      ],
      [
        'Selected seed=303 | Strict TRAIN_SCENARIOS validation (zero held-out leakage)',
        'Hạt giống chọn = 303 | Kiểm định nghiêm ngặt trên tập huấn luyện (Zero-Leakage)',
      ],
    ],
  },
  {
    src: 'fig1_4way_reward_and_completion.svg',
    out: 'fig_3_03_4way_reward.png',
    replacements: [
      [
        'Fig 1. 4-Tier Policy Evaluation: Mean Episodic Reward (Zero-Leakage)',
        'Đối sánh 4 Nhóm Chính sách: Phần thưởng Tích lũy Trung bình (500 tập)',
      ],
      [
        'Plumora v6.1.0 Simulator (14-dim, dt=0.25d, 500 ep, seed=2026 | SE Adaptive comp=97.0%, align=68.6%)',
        'Mô phỏng 14 đặc trưng, Δt = 0,25 ngày, seed = 2026 | Đa cụm: hoàn thành 97,0%, khớp cụm 68,6%',
      ],
    ],
  },
  {
    src: 'fig2_unmasked_violation_rate.svg',
    out: 'fig_3_04_unmasked_violation.png',
    replacements: [
      [
        'Fig 2. Unmasked Invalid Action Rate (DAG &amp; Sequential Invariants)',
        'Tỷ lệ Hành động Thô Bất hợp lệ khi Tắt Lớp che Rào chắn',
      ],
      [
        'Lower is better — measures intrinsic structural learning without Policy Guardrail mask',
        'Thấp hơn là tốt hơn — đo mức độ tự học cấu trúc DAG và thứ tự sư phạm của mô hình',
      ],
    ],
  },
  {
    src: 'fig3_learning_curve_ablation.svg',
    out: 'fig_3_05_ablation_study.png',
    replacements: [
      [
        'Fig 3. GNN-PPO Ablation Study: Sample Budget &amp; Message-Passing Depth',
        'Nghiên cứu Cắt lớp (Ablation Study): Ngân sách Mẫu và Số lớp GNN',
      ],
      [
        'Selected seed=303 | 500 evaluation episodes',
        'Hạt giống chọn = 303 | Đánh giá trên 500 tập mô phỏng (eval_seed = 2026)',
      ],
    ],
  },
  {
    src: 'fig4_microservices_20vu_latency.svg',
    out: 'fig_3_06_20vu_latency.png',
    replacements: [
      [
        'Fig 4. Live 4-Microservices 20-VU Load Benchmark Latency',
        'Độ trễ Thực tế Chịu tải Đồng thời 20 Người dùng Ảo (4 Microservices)',
      ],
      [
        'Measured across API Gateway -&gt; 4 Microservices (0.0% HTTP 5xx)',
        'Đo trực tiếp qua API Gateway tới 4 dịch vụ (Tỷ lệ lỗi máy chủ HTTP 5xx = 0,0%)',
      ],
    ],
  },
];

function findChromiumExecutable() {
  const home = process.env.HOME || '/home/diepvanhieu';
  const cacheDir = path.join(home, '.cache', 'ms-playwright');
  if (!fs.existsSync(cacheDir)) return undefined;
  for (const d of fs.readdirSync(cacheDir).sort().reverse()) {
    if (d.startsWith('chromium-')) {
      const candidate = path.join(cacheDir, d, 'chrome-linux64', 'chrome');
      if (fs.existsSync(candidate)) return candidate;
    }
    if (d.startsWith('chromium_headless_shell-')) {
      const candidate = path.join(cacheDir, d, 'chrome-headless-shell-linux64', 'chrome-headless-shell');
      if (fs.existsSync(candidate)) return candidate;
    }
  }
  return undefined;
}

async function main() {
  fs.mkdirSync(CHARTS_OUT_DIR, { recursive: true });
  const executablePath = findChromiumExecutable();
  const browser = await chromium.launch({ headless: true, ...(executablePath ? { executablePath } : {}) });

  try {
    for (const item of CHARTS) {
      let svg = fs.readFileSync(path.join(CHARTS_SRC_DIR, item.src), 'utf-8');
      for (const [from, to] of item.replacements) {
        if (!svg.includes(from)) {
          throw new Error(`Expected snippet not found in ${item.src}: ${from}`);
        }
        svg = svg.replaceAll(from, to);
      }
      const wMatch = svg.match(/width="(\d+)"/);
      const hMatch = svg.match(/height="(\d+)"/);
      const width = wMatch ? Number(wMatch[1]) : 880;
      const height = hMatch ? Number(hMatch[1]) : 440;

      const page = await browser.newPage({ viewport: { width, height }, deviceScaleFactor: 2 });
      await page.setContent(
        `<!DOCTYPE html><html><body style="margin:0;padding:0;background:#fff;overflow:hidden;">${svg}</body></html>`,
        { waitUntil: 'load' },
      );
      const outPath = path.join(CHARTS_OUT_DIR, item.out);
      await page.screenshot({ path: outPath, type: 'png' });
      await page.close();
      console.log(`Rendered chart ${item.out} (${width}x${height}@2x)`);
    }
  } finally {
    await browser.close();
  }
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
