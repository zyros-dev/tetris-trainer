package main

import "time"

type player struct {
	Now       standing  `json:"now"`
	Before    *standing `json:"before,omitempty"`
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

func (s standing) attackPerPiece() float64 { return s.APM / 60 / s.PPS }

type run struct {
	ReplayID string    `json:"replay"`
	Weight   float64   `json:"weight"`
	At       time.Time `json:"at"`
	Mods     []string  `json:"mods,omitempty"`
	Stats    stats     `json:"stats"`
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
