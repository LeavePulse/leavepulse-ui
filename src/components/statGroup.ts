import type { InjectionKey } from "vue"

/*
 * Set by LpStatGroup for the stats inside it: a stat in a group is a tile
 * unless it names its own variant. Its own module so LpStat reads it without
 * importing the group.
 */
export const STAT_GROUP: InjectionKey<true> = Symbol("lp-stat-group")
