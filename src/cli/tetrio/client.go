package main

import (
	"encoding/json"
	"errors"
	"fmt"
	"io"
	"net/http"
	"time"
)

const userAgent = "tetrio-rank-study/1.0"

// client reads one server, one slow request at a time.
type client struct {
	root string
	gap  time.Duration
	http http.Client
	last time.Time
}

// newChannel reads the public Tetra Channel API, whose rules ask for about one request a second.
func newChannel() *client {
	return &client{root: "https://ch.tetr.io/api", gap: 1100 * time.Millisecond, http: http.Client{Timeout: 30 * time.Second}}
}

// newInoue reads replays from inoue.szy.lol, which passes them on from TETR.IO with a bot
// account. It is not affiliated with TETR.IO, asks not to be spammed, and refuses more
// than about 15 replays a minute.
func newInoue() *client {
	return &client{root: "https://inoue.szy.lol/api", gap: 4 * time.Second, http: http.Client{Timeout: time.Minute}}
}

var errNotFound = errors.New("not found")

// get reads a Tetra Channel reply.
func (c *client) get(path string, into any) error {
	body, err := c.fetch(path)
	if err != nil {
		return err
	}
	var reply struct {
		Success bool                 `json:"success"`
		Error   struct{ Msg string } `json:"error"`
		Data    json.RawMessage      `json:"data"`
	}
	if err := json.Unmarshal(body, &reply); err != nil {
		return fmt.Errorf("%s: %w", path, err)
	}
	if !reply.Success {
		return fmt.Errorf("%s: %s", path, reply.Error.Msg)
	}
	return json.Unmarshal(reply.Data, into)
}

// fetch waits longer and longer when the server is busy, then gives up.
func (c *client) fetch(path string) ([]byte, error) {
	var err error
	for attempt := range 4 {
		time.Sleep(time.Duration(attempt*attempt) * 20 * time.Second)
		var body []byte
		var retry bool
		if body, retry, err = c.try(path); err == nil || !retry {
			return body, err
		}
	}
	return nil, err
}

func (c *client) try(path string) (body []byte, retry bool, err error) {
	time.Sleep(time.Until(c.last.Add(c.gap)))
	c.last = time.Now()

	req, err := http.NewRequest(http.MethodGet, c.root+path, nil)
	if err != nil {
		return nil, false, err
	}
	req.Header.Set("User-Agent", userAgent)
	res, err := c.http.Do(req)
	if err != nil {
		return nil, true, err
	}
	defer res.Body.Close()
	switch {
	case res.StatusCode == http.StatusNotFound:
		return nil, false, fmt.Errorf("%s: %w", path, errNotFound)
	case res.StatusCode != http.StatusOK:
		busy := res.StatusCode == http.StatusTooManyRequests || res.StatusCode >= 500
		return nil, busy, fmt.Errorf("%s: %s", path, res.Status)
	}
	body, err = io.ReadAll(res.Body)
	return body, err != nil, err
}
