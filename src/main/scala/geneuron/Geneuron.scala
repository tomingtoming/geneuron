package geneuron

import java.util.logging.{Level, Logger}

import geneuron.creature.Creature
import geneuron.info.Notification
import org.newdawn.slick._
import scala.util.Random

object Geneuron {
  def main(args: Array[String]) {
    try {
      val appgc = new AppGameContainer(new Geneuron("Geneuron"))
      appgc.setDisplayMode(800, 600, false)
      appgc.start()
    } catch {
      case ex: SlickException => Logger.getLogger(classOf[Geneuron].getName).log(Level.SEVERE, null, ex)
    }
  }
}

class Geneuron(gamename: String) extends BasicGame(gamename) {
  var creatures: Seq[Creature] = Nil
  val viewpoint: ViewPoint = new ViewPoint
  var terminate: Boolean = false
  var pause: Boolean = false
  def init(gc: GameContainer): Unit = {
    gc.setShowFPS(false)
    reset()
  }
  def reset(): Unit = {
    creatures = (1 to Coefficient.count) map { _ =>
      new Creature(
        Random.nextFloat() * Coefficient.drop,
        Random.nextFloat() * Coefficient.drop
      )
    }
  }
  def update(gc: GameContainer, i: Int): Unit = {
    val kd = gc.getInput.isKeyDown _
    val kp = gc.getInput.isKeyPressed _
    if (kd(Input.KEY_ESCAPE)) terminate = true
    if (kd(Input.KEY_SPACE)) pause = !pause
    if (kd(Input.KEY_Z)) viewpoint.zoom *= 1.05F
    if (kd(Input.KEY_X)) viewpoint.zoom *= 0.95F
    if (kd(Input.KEY_LEFT)) viewpoint.x += viewpoint.zoom * 5.0F
    if (kd(Input.KEY_RIGHT)) viewpoint.x -= viewpoint.zoom * 5.0F
    if (kd(Input.KEY_UP)) viewpoint.y += viewpoint.zoom * 5.0F
    if (kd(Input.KEY_DOWN)) viewpoint.y -= viewpoint.zoom * 5.0F
    if (kd(Input.KEY_R)) reset()
    if(!pause) {
      creatures = creatures.filter { creature =>
        /**
         * Input: Environment, Output: Decisions
         * I.  0: Forward eye target distance
         * I.  1: Forward eye target R
         * I.  2: Forward eye target G
         * I.  3: Forward eye target B
         * I.  4: Half left eye target distance
         * I.  5: Half left eye target R
         * I.  6: Half left eye target G
         * I.  7: Half left eye target B
         * I.  8: Half right eye target distance
         * I.  9: Half right eye target R
         * I. 10: Half right eye target G
         * I. 11: Half right eye target B
         * I. 12: Left eye target distance
         * I. 13: Left eye target R
         * I. 14: Left eye target G
         * I. 15: Left eye target B
         * I. 16: Right eye target distance
         * I. 17: Right eye target R
         * I. 18: Right eye target G
         * I. 19: Right eye target B
         */
        creature.io.update(0, Random.nextFloat())
        creature.io.update(1, Random.nextFloat())
        creature.io.update(2, Random.nextFloat())
        creature.io.update(3, Random.nextFloat())
        creature.io.update(4, Random.nextFloat())
        creature.io.update(5, Random.nextFloat())
        creature.io.update(6, Random.nextFloat())
        creature.io.update(7, Random.nextFloat())
        creature.io.update(8, Random.nextFloat())
        creature.io.update(9, Random.nextFloat())
        creature.io.update(10, Random.nextFloat())
        creature.io.update(11, Random.nextFloat())
        creature.io.update(12, Random.nextFloat())
        creature.io.update(13, Random.nextFloat())
        creature.io.update(14, Random.nextFloat())
        creature.io.update(15, Random.nextFloat())
        creature.io.update(16, Random.nextFloat())
        creature.io.update(17, Random.nextFloat())
        creature.io.update(18, Random.nextFloat())
        creature.io.update(19, Random.nextFloat())
        creature.update()
      }
    }
  }
  def render(gc: GameContainer, g: Graphics): Unit = {
    if (terminate) {
      gc.exit()
    } else {
      g.pushTransform()
      g.scale(viewpoint.zoom, viewpoint.zoom)
      g.translate(viewpoint.x, viewpoint.y)
      creatures.toArray.foreach(_.render(gc, g))
      g.popTransform()
      Notification.render(gc, g, this)
    }
  }
}
