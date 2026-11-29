import type { Metadata } from "next";
import type { ReactNode } from "react";
import "./globals.css";

export const metadata: Metadata = {
  title: "历史科普视频工作流工具包",
  description: "稿子到画面、字幕、配乐时间轴的自动化工作流，下载后上传 GitHub 使用。",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="zh-CN">
      <body className="bg-slate-950 text-slate-100 antialiased">{children}</body>
    </html>
  );
}
