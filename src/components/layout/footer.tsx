export default function Footer() {
  const cols = [
    { title: 'Sản phẩm', links: ['Nền tảng', 'Luyện tập', 'Phòng thử', 'Đánh giá'] },
    { title: 'Công ty', links: ['Giới thiệu', 'Khách hàng', 'Tuyển dụng', 'Liên hệ'] },
    { title: 'Tài nguyên', links: ['Bài viết', 'Hướng dẫn', 'Nhật ký cập nhật', 'Bảo mật'] },
    { title: 'Pháp lý', links: ['Riêng tư', 'Điều khoản', 'DPA', 'Niềm tin'] },
  ]
  return (
    <footer className="footer-root" style={{ borderTop: '1px solid var(--border)', padding: '64px 48px' }}>
      <div className="footer-grid" style={{ margin: '0 auto', maxWidth: 1152, display: 'grid', gap: 40, gridTemplateColumns: 'repeat(5, 1fr)' }}>
        <div>
          <div style={{ display: 'flex', alignItems: 'center', gap: 6 }}>
            <span style={{ fontSize: 16, fontWeight: 600, letterSpacing: '-0.02em' }}>Neuralearn</span>
            <span style={{ height: 8, width: 8, borderRadius: 2, background: 'var(--primary)' }} />
          </div>
          <p style={{ marginTop: 12, fontSize: 12, color: 'var(--muted-foreground)' }}>
            Học cho kỷ nguyên AI tác nhân.
          </p>
        </div>
        {cols.map(c => (
          <div key={c.title}>
            <p style={{ marginBottom: 12, fontSize: 14, fontWeight: 600, textTransform: 'uppercase', letterSpacing: '0.05em', color: 'var(--foreground)' }}>{c.title}</p>
            <ul style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 8 }}>
              {c.links.map(l => (
                <li key={l}><a href="#" className="footer-link" style={{ fontSize: 14, color: 'var(--muted-foreground)' }}>{l}</a></li>
              ))}
            </ul>
          </div>
        ))}
      </div>
      <div className="footer-bottom" style={{ margin: '48px auto 0', maxWidth: 1152, paddingTop: 24, borderTop: '1px solid var(--border)', display: 'flex', justifyContent: 'space-between', fontSize: 14, color: 'var(--muted-foreground)' }}>
        <span>© {new Date().getFullYear()} Neuralearn, Inc.</span>
        <span>Được xây cho kỷ nguyên tác nhân.</span>
      </div>
    </footer>
  )
}
