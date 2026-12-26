package main

import "time"

// player is one line of the data file. It holds no name, account ID or country.
type player struct {
	Now       standing  `json:"now"`
	Before    *standing `json:"before,omitempty"` // how they finished the previous season
	QuickPlay *run      `json:"quickPlay,omitempty"`
}

type standing struct {
	Rank  string  `json:"rank"`
	TR    float64 `json:"tr"`
	APM   float64 `json:"apm"`
	PPS   float64 `json:"pps"`
	VS    float64 `json:"vs"`
	Games int     `json:"gamesplayed"`
}

// attackPerPiece is how much each placed piece hurts the opponent.
func (s standing) attackPerPiece() float64 { return s.APM / 60 / s.PPS }

// run is this week's best Quick Play game, with everything the player did in it.
type run struct {
	ReplayID string `json:"replay"` // the replay itself is deleted when the week ends
	// Weight undoes the sampling: how many runs like this one each sampled run stands for.
	Weight float64   `json:"weight"`
	At     time.Time `json:"at"`
	Mods   []string  `json:"mods,omitempty"`
	Stats  stats     `json:"stats"`
}

type stats struct {
	Inputs   int     `json:"inputs"`
	Holds    int     `json:"holds"`
	TopCombo int     `json:"topcombo"`
	TopB2B   int     `json:"topbtb"`
	Pieces   int     `json:"piecesplaced"`
	TimeMS   float64 `json:"finaltime"`
	Clears   struct {
		Singles      int `json:"singles"`
		Doubles      int `json:"doubles"`
		Triples      int `json:"triples"`
		Quads        int `json:"quads"`
		AllSpins     int `json:"minitspins"`
		TSpinSingles int `json:"tspinsingles"`
		TSpinDoubles int `json:"tspindoubles"`
		TSpinTriples int `json:"tspintriples"`
		AllClears    int `json:"allclear"`
	} `json:"clears"`
	Garbage struct {
		Attack   float64 `json:"attack"`
		Cleared  float64 `json:"cleared"`
		Received float64 `json:"received"`
		MaxSpike float64 `json:"maxspike_nomult"`
	} `json:"garbage"`
	Finesse struct {
		Faults int `json:"faults"`
	} `json:"finesse"`
}
