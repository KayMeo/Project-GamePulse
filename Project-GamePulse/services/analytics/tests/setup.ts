// Unit test không cần DB: đặt URL giả nếu thiếu (pool pg chỉ kết nối khi có truy vấn).
process.env.NODE_ENV = "test";
process.env.CACHE_TTL_SECONDS ??= "0";
