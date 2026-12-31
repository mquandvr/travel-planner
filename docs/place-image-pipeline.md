# Quy trình lấy ảnh cho Khách sạn, Món ăn và Vui chơi (`docs/place-image-pipeline.md`)

Tài liệu này mô tả cơ chế tìm kiếm, lọc chất lượng, cache và hiển thị ảnh thực tế cho 3 nhóm địa điểm chính trong **Travel Planner**: **Khách sạn (`hotel`)**, **Món ăn (`food`)** và **Vui chơi / Tham quan (`play`)**.

---

## 1. Tổng quan kiến trúc

- **Nguồn dữ liệu miễn phí (không dùng API trả phí):** OpenStreetMap tags (`image`, `wikimedia_commons`, `wikipedia`, `wikidata`), Wikidata API, Wikipedia API (`en`, `zh`, `vi`), Wikimedia Commons API, và tuỳ chọn Mapillary Street View.
- **Mục tiêu chất lượng:** Gom **4–5 ảnh thực tế không trùng lặp** (`TARGET_GALLERY_PHOTOS = 5`, `MIN_GALLERY_PHOTOS = 4`) cho mỗi địa điểm.
- **Điểm điều phối trung tâm:**
  - `src/services/place-image.helper.ts` (`resolvePlaceRealImage`, `enrichPlacesWithRealImages`, `batchPreResolveWikipediaImages`)
  - `src/services/place-image-runner.helper.ts` (`runPlaceImageResolution`) & `src/services/place-image-compound.helper.ts` (`resolveCompoundPlaceImages`, `resolveFoodStreetImages`)
  - `src/common/ui/place-image-entity.helper.ts` (`splitCompoundPlaceEntities`, `interleaveRoundRobinUrls`, `isFoodStreetEntity`, `extractFoodStreetRootName`, `hasSingleRestaurantSkylineNoise`, `filterCrossCardDuplicateUrls`, `claimCanonicalMediaKeys`, `collectUsedCanonicalKeys`)

---

## 2. Quy trình lấy ảnh theo 2 tầng (Pipeline)

### Bước 0 — Batch Pre-Resolve trên Wikipedia
- Thực hiện tại `src/services/wikimedia-batch-images.helper.ts`.
- Gom tối đa **30 tiêu đề/request** (`titles=A|B|C`) gửi lên `en.wikipedia.org` và `zh.wikipedia.org` với `format=json&formatversion=2&origin=*` và `prop=pageimages|coordinates|categories|pageprops` (`ppprop=wikibase-shortdesc`), lưu cache tạm (`isPartial: true`).
- **Chốt 1 (Chuẩn hoá key & chặn tên cụt/chuỗi chung):** Chuẩn hoá `.normalize('NFC')`; bỏ qua phần prefix Latin bị cắt cụt (`<= 4` ký tự hoặc thương hiệu đơn lẻ như `Tam`, `Courtyard`, `Sheraton`, `Hilton`, `Marriott`, `Ibis`, `Holiday Inn`, `Hotel`, `Central`, `Grand`, `Plaza`, `Park`) khi đã có tên gốc bản địa CJK/Thái, và bỏ qua Bước 0 `titles=` với tên thương hiệu chuỗi / 1 token thực nghĩa.

### Tier 1 — Ảnh định danh chính xác (Exact Entity)
Thực hiện tại `src/services/place-image-wiki-providers.helper.ts` và `src/services/place-image-commons.helper.ts` (100% dùng `format=json&formatversion=2&origin=*`):
1. **OSM tags trực tiếp:**
   - `osmTags.image`: dùng trực tiếp nếu là URL hợp lệ hoặc `File:...` trên Wikimedia Commons.
   - `osmTags.wikimedia_commons`: lấy danh sách ảnh trong `Category:` hoặc file cụ thể.
   - `osmTags.wikipedia`: tra trực tiếp bài Wikipedia (`en`/`zh`/`vi`) kèm `coordinates|categories|pageprops` và mở rộng gallery qua `prop=images`.
   - `osmTags.wikidata`: kiểm tra toạ độ (`P625`) trước khi lấy ảnh chính (`P18`), danh mục Commons (`P373`) và `haswbstatement:P180=<QID>`.
2. **Wikidata Entity Search (`wbsearchentities`):**
   - Không truy vấn đơn lẻ tên cụt/thương hiệu chuỗi; bắt buộc ghép `<English Brand/Name> <Destination City EN>` hoặc ưu tiên `<Native Name>`.
   - Nếu thực thể có `P625` vượt Geo-Fence → loại bỏ toàn bộ; nếu thiếu `P625` trên địa điểm có toạ độ OSM → chỉ chấp nhận khi label/description/category khớp **đồng thời** tên riêng địa điểm VÀ thành phố điểm đến (`matchesEntityAndDestination()`).
3. **Wikipedia Gallery:**
   - Tìm bài viết trên `zh.wikipedia.org` và `en.wikipedia.org`, kiểm tra `coordinates` (hoặc yêu cầu khớp đồng thời tên địa điểm + thành phố khi bài không có toạ độ), nối sang `wikibase_item` (`P373`) và lọc sâu `prop=images` qua `extmetadata`.

### Tier 2 — Tìm kiếm không gian hẹp & từ khoá bổ trợ
Thực hiện tại `src/services/place-image-commons.helper.ts`:
1. **Wikimedia Commons Geosearch:** gửi `ggsprimary=all&ggsnamespace=6&format=json&formatversion=2&origin=*` cùng `iiprop=url|size|mime|extmetadata` trong bán kính `120m` → `250m`.
2. **Food Keyword Search (chỉ dành cho Món ăn):** trích từ khoá món ăn đặc trưng bằng `extractFoodSearchKeyword()`.
3. **Wikimedia Commons CirrusSearch (`generator=search`):** tự động gắn toán tử loại trừ `filetype:bitmap -incategory:"Scanned books" -incategory:"Paintings" -incategory:"Maps" -incategory:"Logos" -incategory:"Coats of arms"` và yêu cầu `iiprop=url|size|mime|extmetadata`.
4. **Wikipedia tiếng Việt (`vi`):** chỉ chạy cho điểm đến **trong nước**, không chạy cho món ăn hoặc điểm đến nước ngoài.
5. **Mapillary Street View (tuỳ chọn):** gửi `fields=id,thumb_1024_url,compass_angle,geometry,is_pano`, `bbox=minLng,minLat,maxLng,maxLat` trong `80m`, loại `is_pano === true`, và lọc góc chụp cách nhau `>= 40°`.

---

## 3. Khác biệt xử lý giữa Khách sạn, Món ăn và Vui chơi

| Nhóm | Entry point | Khác biệt chính trong Pipeline |
| :--- | :--- | :--- |
| **Khách sạn** (`hotel`) | `src/features/hotel/infrastructure/hotel-wikimedia-image.helper.ts` (`resolveHotelImageFromWikimedia`, `enrichHotelsWithWikimediaImages`) | • Tách **Brand/Identity Tokens** khỏi **Street/District/Generic Tokens** (`HOTEL_LOCATION_TOKENS`, `HOTEL_CJK_LOCATION_SEGMENTS`): cấm nhận ảnh chỉ khớp tên đường/quận/sông (`Nanjing Road`, `The Bund`, `Han`, `步行街`) không khớp thương hiệu.<br>• Loại bỏ `广场`/`mall` khỏi whitelist khách sạn và chặn tạp nhiễu bán lẻ/TTTM/cầu/sông/đền/pháo đài (`shopping mall`, `pedestrian street`, `bridge`, `river`, `fort`, `wat`, `forbidden city`, `optical`, `眼镜`, `百联`, `世茂`, `商场`) qua `hasForbiddenHotelRetailOrMallNoise()`.<br>• **Ưu tiên khớp chính xác trước Geosearch:** truy vấn Commons theo tên khách sạn trước; nếu đã có `>= 1` ảnh khớp thương hiệu thì bỏ qua Geosearch (không nhồi ảnh tòa nhà/khách sạn kế bên). Khi rơi xuống Geosearch (`120m` → `250m`), chặn ảnh Panoramio chung (`isGenericPanoramioNoise()`), cầu/sông/đền/pháo đài/ga metro/tòa tháp khác; chỉ nhận ảnh `<= 45m` không dính quán ăn/tiệm nhỏ HOẶC có từ khóa lưu trú/mặt tiền (`hotel`, `resort`, `facade`, `exterior`, `lobby`, `酒店`, `宾馆`, `饭店`, `大厦`). 0 ảnh đạt chuẩn → fallback SVG sạch. |
| **Món ăn** (`food`, `restaurant`, `cafe`, `street_food`) | `src/services/place-image-runner.helper.ts` + `src/services/place-image-compound.helper.ts` + `src/common/ui/place-image-entity.helper.ts` | • **Phố ẩm thực / Chợ đêm** (`Food Street`, `Night Market`, `Snack Street`, `美食街`, `夜市` qua `isFoodStreetEntity()`): tách tên đường gốc (`Huanghe Road`/`黄河路`, `Yunnan South Road`/`云南南路`), chạy Tier 1 + Geosearch `250m` lấy ảnh con phố làm `images[0]` trước rồi ghép ảnh món đặc trưng riêng (`extractDistinctFoodDishQueries()`).<br>• **Quán ăn đơn lẻ:** ưu tiên truy vấn món Signature (`crab roe noodles` / `蟹黄面`, tách riêng profile `banh_xeo` & `banh_trang_cuon`), chặn tạp nhiễu tháp/skyline (`hasSingleRestaurantSkylineNoise()`), chặn ảnh chỉ chụp đường phố (`hasFoodStreetOnlyNoise()`), chặn ảnh `MyPlate`/`USDA`/ẩm thực sai quốc gia (`Serbian`), và đối chiếu `DISH_MATCH_PROFILES` (`forbiddenTokens`). |
| **Vui chơi / Tham quan** (`play`) | `src/services/place-image.helper.ts` + `src/services/place-image-compound.helper.ts` | • **Compound POI Splitter (`splitCompoundPlaceEntities()`):** tách địa điểm ghép (`&`, `/`, `+`, `and`, `và`, VD `Disneytown & Wishing Star Park` → `Disneytown`/`迪士尼小镇` + `Wishing Star Park`/`星愿公园`), chạy Tier 1 trên từng thực thể con rồi trộn round-robin (`interleaveRoundRobinUrls()`); khi khớp `>= 2` ảnh sub-entity sẽ bỏ qua fallback rộng tránh kéo ảnh biểu tượng thực thể mẹ (`Shanghai Disneyland`).<br>• Geosearch `250m` lọc qua `hasPlayGeosearchNoise()`: chặn ga tàu điện ngầm/sân ga (`underground station`, `line 8`, `platform`, `地铁站`), nhà hàng/quán ăn, cơ quan ngoại giao, ảnh số xe buýt (`\d{5,}_at_`) và vật thể ngẫu nhiên (`kite`/`风筝`). |

---

## 4. Bộ lọc chất lượng & Chống ảnh sai

Cài đặt tại `src/common/ui/place-image-relevance.helper.ts`, `src/common/ui/place-image-query.helper.ts` và `src/common/ui/place-image-relevance.data.ts`:

- **Geo-Fence cứng (Haversine) & Khóa thiếu GPS:**
  - Có GPS: `<= 300m` (`MAX_GEOSEARCH_STREET_METERS`), `<= 800m` (`MAX_WIKI_ARTICLE_GEO_METERS`), `<= 1200m` (`MAX_GEO_FENCE_METERS`).
  - **Không có GPS (Free Search / bài không toạ độ):** metadata (`title`, `ObjectName`, `ImageDescription`, `Categories`) bắt buộc khớp **đồng thời** tên thành phố điểm đến (EN hoặc bản địa như `Shanghai`/`上海`) VÀ Identity Token của địa điểm.
- **Chống sai thành phố, sai quốc gia & tiếng Việt lạc điểm đến nước ngoài:**
  - `hasWrongCityContradiction()` + `hasWrongCountryOrForeignLanguageContradiction()`: loại ảnh nhắc tới thành phố/quốc gia khác (VD Áo/Việt Nam khi điểm đến là Thượng Hải) hoặc chứa dấu tiếng Việt / `Trung tâm thương mại` tại điểm đến nước ngoài.
  - `isGenericDestinationQuery()` & `isStandaloneAmbiguousQuery()`: chặn truy vấn chỉ có tên thành phố/thương hiệu chuỗi đơn lẻ.
- **Lọc sâu tài liệu scan, sách cổ, tranh vẽ, chân dung (`extmetadata` + MIME):**
  - Chỉ nhận MIME ảnh bitmap (`image/jpeg`, `image/png`, `image/webp`, `image/avif`); loại `.svg`, `.gif`, `.tif`, `.pdf`, `.djvu`.
  - Kích thước tối thiểu `200×140`, tỷ lệ khung hình `0.45–3.2`.
  - Chặn mẫu vật sinh học iNaturalist (`INATURALIST_SPECIMEN_RE` sau khi tách query `?utm_source=...`), ảnh dinh dưỡng `MyPlate`/`USDA`, bộ sưu tập tranh bảo tàng (`artcollection`/`palacemuseum`), sách/tài liệu scan (`book`, `djvu`, `pdf`, `manuscript`, `woodblock`, `古籍`, `书`, `卷`) và tranh vẽ/chân dung/biểu tượng (`painting`, `portrait`, `emperor`, `dynasty`, `coat of arms`, `logo`, `map`, `画像`, `肖像`).
  - Khử trùng ảnh cùng gốc qua `extractCanonicalMediaFilenameKey()` và **Cross-Card Image Deduplication Pool** (`usedCanonicalKeys` chuẩn hoá bỏ prefix kích thước `500px-`/`960px-`) tại `enrichPlacesWithRealImages()`, `enrichHotelsWithWikimediaImages()`, `applyResolvedPlacePhotos()` & bộ đồng bộ nền/cuộn — đảm bảo 0 ảnh trùng giữa các thẻ cùng tab (`images[0]` tuyệt đối duy nhất).

---

## 5. Rate-Limit, Cache, Tải nền & Hiển thị UI

- **Rate-Limiter chống HTTP `429`** (`src/services/wikimedia-rate-limiter.helper.ts`):
  - Giới hạn tối đa **3 request song song**, giãn cách tối thiểu **220ms**, trần **140 req/phút**, dùng mốc thumbnail chuẩn Wikimedia (`120, 250, 330, 500, 960, 1280` px).
  - Gộp các request `GET` trùng URL đang chạy (`inFlightUrls`) và tự retry theo `Retry-After` / exponential backoff.
- **Cache 3 tầng** (`src/services/place-image-cache.helper.ts`):
  - **RAM (`memUrlCache`)** → **`localStorage`** (`tp_place_image_cache_v13`, `CACHE_VERSION = 13`, TTL 7 ngày, tối đa 200 mục) → **`IndexedDB`** (`travel-planner-image-cache-v13`, lưu cả URL và Blob offline). Tăng version tự động vô hiệu hoá cache cũ bị bẩn/trùng. `enrichPlacesWithRealImages()` truyền `place.city || destination` theo từng điểm để hành trình đa thành phố (VD Thượng Hải + Tô Châu + Hàng Châu) geo-gate chuẩn theo thành phố riêng kết hợp `LANDMARK_ALIASES` & `jiangnan_regional_dishes`.
- **Tải nền theo viewport & cuộn trang:**
  - `src/features/itinerary/ui/controllers/place-image-sync.controller.ts`: xử lý ưu tiên các mục trong viewport đầu (`ENRICH_CONCURRENCY = 3`) và preload CDN theo lô (`6` ảnh song song).
  - `src/features/itinerary/ui/controllers/place-image-scroll-queue.helper.ts`: dùng `IntersectionObserver` (`rootMargin: 400px`) để tải dần ảnh các thẻ phía dưới khi người dùng cuộn tới.
- **Vòng đời Skeleton-First & Fallback:**
  - `src/common/ui/image-lifecycle.helper.ts` theo dõi 4 trạng thái `'pending' | 'loading' | 'loaded' | 'exhausted'`.
  - Hiển thị `<trip-skeleton-player>` khi đang tải (giữ nguyên khung tỷ lệ `CLS = 0.00`).
  - Chỉ fallback sang SVG theo chủ đề (`src/common/ui/image-fallback.helper.ts`) hoặc trạng thái chưa có ảnh khi tất cả nguồn đều rỗng (`exhausted`), đang ở chế độ `text_only`/offline, hoặc ảnh lỗi/timeout (`src/features/itinerary/domain/place-media.helper.ts`).
