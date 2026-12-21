use ephemeral_rollups_sdk::vrf::rnd::random_u8_with_range;

pub const HEADLINE_COUNT: u8 = 16;

pub const HEADLINE_BPS: [i32; HEADLINE_COUNT as usize] = [
    900, -1100, 400, -500, 1500, -1800, 250, -300, 700, -700, 1200, -1300, 150, -200, 2200, -2500,
];

pub fn pick_headline(randomness: &[u8; 32]) -> (u8, i32) {
    let id = random_u8_with_range(randomness, 0, HEADLINE_COUNT - 1);
    (id, HEADLINE_BPS[id as usize])
}

pub fn news_seed(table: &[u8; 32], client_seed: u8, news_seq: u32, now: i64) -> [u8; 32] {
    let mut seed = *table;
    seed[0] ^= client_seed;
    for (i, b) in news_seq.to_le_bytes().iter().enumerate() {
        seed[1 + i] ^= b;
    }
    for (i, b) in now.to_le_bytes().iter().enumerate() {
        seed[5 + i] ^= b;
    }
    seed
}
