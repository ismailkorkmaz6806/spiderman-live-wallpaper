# Spider-Man 3D Cinematic Live Wallpaper

Three.js r160 tabanlı, gerçek 3D rigged Spider-Man modeli, 3D şehir kuleleri, Chaos City asfalt yolları & 3D trafik arabaları, gün batımı sinematik ışıklandırma ve PC açılış/kapanış ekrana ağ atma animasyonlarına sahip canlı duvar kağıdı.

## Özellikler
- **Gerçek 3D Rigged Spider-Man (`spiderman.glb`):** Mixamo kemik animasyonuyla sarkaç fiziğine göre sallanma, havada süzülme ve takla.
- **Gerçek Bina Cephesine Ağ Bağlantısı:** Ağın ucu doğrudan 3D gökdelen cephelerine saplanır.
- **Sinematik Gün Batımı Işığı:** Alçak turuncu güneş, mavi gökyüzü ortam ışığı, yumuşak gölgeler (`PCFSoftShadowMap`), ACES tone mapping, atmosferik sis ve yarı çözünürlüklü hafif Bloom.
- **Canlı Şehir & 60 FPS Optimizasyon:** 4 şeritte akan 3D arabalar (`car.glb`), yumuşak bulutlar, havada süzülen parçacıklar, `InstancedMesh` sokak detayları, `DPR <= 1.5` ve gizli sekmede otomatik duraklatma.
- **Açılış (`S`) & Kapanış (`E`) Cama Ağ Atma:** PC açılırken ve kapanırken Spider-Man doğrudan kamera lensine ağ fırlatır.

## Kısayollar
- `S`: Açılış ağı animasyonu
- `E`: Kapanış ağı animasyonu
- `T`: Tema değiştir (`Gün Batımı` / `Gündüz NYC` / `Alacakaranlık`)
- `K`: Kostüm değiştir (`Klasik` / `Doomsday` / `Symbiote`)
- `V`: Kamera açısı (`Sinematik` / `Geniş Açı` / `Yakın`)
- `B`: Sinematik Bloom & hız efektlerini aç/kapa
- `F`: Tam ekran
- `H`: Menüyü gizle/göster

## Çalıştırma (Linux / Ubuntu)
```bash
./launcher.sh preview
./launcher.sh startup
./launcher.sh install-autostart
./launcher.sh shutdown-pc
```
