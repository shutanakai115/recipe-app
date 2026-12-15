// 層の境界: 決まりを書く src/lib は、DB・サーバー・画面のどれにも依存しない
module.exports = {
  forbidden: [
    {
      name: 'lib-is-pure',
      severity: 'error',
      from: { path: '^src/lib/' },
      to: { path: '^src/(db|worker|client)/' },
    },
  ],
  options: { parser: 'swc', tsConfig: { fileName: 'tsconfig.json' }, doNotFollow: { path: 'node_modules' } },
}
