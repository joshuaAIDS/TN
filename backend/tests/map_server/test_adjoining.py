"""Adjoining surveys grouped into north / east / south / west."""
import _targets  # noqa: F401  (puts backend/ on the import path)
from shapely.geometry import box

import adjoining

PLOT = box(78.0, 10.0, 78.001, 10.001)


def test_each_side_of_a_square():
    named = [("N", box(78.0, 10.001, 78.001, 10.002)), ("E", box(78.001, 10.0, 78.002, 10.001)),
             ("S", box(78.0, 9.999, 78.001, 10.0)), ("W", box(77.999, 10.0, 78.0, 10.001))]
    assert adjoining.by_side(PLOT, named) == {"north": ["N"], "east": ["E"], "south": ["S"], "west": ["W"]}


def test_side_with_most_shared_boundary_wins():
    l_shape = box(78.0, 10.001, 78.002, 10.002).union(box(78.001, 10.0009, 78.002, 10.001))
    named = [("12", l_shape.difference(PLOT))]
    assert adjoining.by_side(PLOT, named)["north"] == ["12"]


def test_split_survey_listed_once_and_numbers_sorted():
    named = [("10", box(78.0, 10.001, 78.0005, 10.002)), ("10", box(78.0005, 10.001, 78.001, 10.002)),
             ("9", box(78.001, 10.0, 78.002, 10.001)), ("112", box(78.001, 10.0005, 78.002, 10.001))]
    out = adjoining.by_side(PLOT, named)
    assert out["north"] == ["10"] and out["east"] == ["9", "112"]


def test_corner_contact_only():
    out = adjoining.by_side(PLOT, [("7", box(78.001, 10.001, 78.002, 10.002))])
    assert sum(out.values(), []) == ["7"]


def test_no_neighbours():
    assert adjoining.by_side(PLOT, []) == {s: [] for s in adjoining.SIDES}
