//! The program's rank sums are the server's (docs/23): the same cases as tools/indexer/ranks.test.ts and the game's RankTests.
use fall_rush::rank::{award, out, out_of, season_of, tier_of, SEASON1_AT, SEASON_S};

#[test]
fn the_points_are_the_servers() {
    let mut n = 0;
    for l in include_str!("../../../client-unity/Assets/_Game/Tests/EditMode/rank-cases.txt").lines() {
        let c: Vec<&str> = l.split(',').collect();
        let o = match c[2] { "r1" => out::R1, "r2" => out::R2, "r3" => out::R3, "third" => out::THIRD, "second" => out::SECOND, "crown" => out::CROWN, _ => out::LEFT };
        assert_eq!(award(c[0].parse().unwrap(), c[1].parse().unwrap(), o, c[4] == "1", c[5].parse().unwrap()), c[6].parse::<u32>().unwrap(), "{l}");
        n += 1;
    }
    assert_eq!(n, 14 * 7 * 4);
}

#[test]
fn leaving_keeps_the_rounds_you_reached() {
    assert_eq!([out_of(out::R1, 0), out_of(out::R3, 1), out_of(out::THIRD, 2), out_of(out::SECOND, 3), out_of(out::CROWN, 4), out_of(out::R1, 1)], [out::LEFT, out::R2, out::R3, out::THIRD, out::CROWN, out::R1]);
}

#[test]
fn seasons_and_tiers() {
    assert_eq!([season_of(SEASON1_AT - 1), season_of(SEASON1_AT), season_of(SEASON1_AT + SEASON_S - 1), season_of(SEASON1_AT + SEASON_S)], [0, 1, 1, 2]);
    assert_eq!([tier_of(0), tier_of(399), tier_of(400), tier_of(1999), tier_of(2000), tier_of(99_999)], [0, 0, 1, 4, 5, 5]);
}
