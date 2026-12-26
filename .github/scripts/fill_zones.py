"""Fill copper zones so DRC and Gerbers see the finished board."""
import sys
import pcbnew

board = pcbnew.LoadBoard(sys.argv[1])
pcbnew.ZONE_FILLER(board).Fill(board.Zones())
pcbnew.SaveBoard(sys.argv[2], board)
print("filled", len(board.Zones()), "zones")
